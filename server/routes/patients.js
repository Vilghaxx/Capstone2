const { Router } = require('express')
const { db, rtdb } = require('../db')
const { authenticate, clearUserCache, requireRole, requirePatientAccess, withErrors } = require('../middleware')
const { patientFormSchema, patientNotesSchema, patientXraySchema, handleValidationError } = require('../validate').default
const { PAGINATION_DEFAULTS, ROLES, PERMANENT_TEETH, TOOTH_STATUSES } = require('../constants')

const router = Router()

function normalizeXrayList(raw, legacyUrl) {
  if (Array.isArray(raw)) return raw.filter(Boolean)
  if (raw && typeof raw === 'object') return Object.values(raw).filter(Boolean)
  if (legacyUrl) return [legacyUrl]
  return []
}

async function readPatientXrays(patientId, legacyPatient) {
  const snap = await rtdb.ref(`patientXrays/${patientId}`).once('value')
  if (snap.exists()) {
    return normalizeXrayList(snap.val(), null)
  }
  return normalizeXrayList(legacyPatient?.xrays, legacyPatient?.xrayUrl)
}

// GET /api/patients?search=&page=&limit=
router.get('/', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const searchParam = (req.query.search || '').trim().toLowerCase()
  const rawPage = Number(req.query.page || PAGINATION_DEFAULTS.PAGE)
  const rawLimit = Number(req.query.limit || PAGINATION_DEFAULTS.LIMIT)

  const page =
    Number.isFinite(rawPage) && rawPage > 0
      ? Math.floor(rawPage)
      : PAGINATION_DEFAULTS.PAGE
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), PAGINATION_DEFAULTS.MAX_LIMIT)
      : PAGINATION_DEFAULTS.LIMIT

  // Single RTDB read instead of separate count() + findMany().
  let all = await db.patient.findMany({ orderBy: { createdAt: 'desc' } })

  if (searchParam) {
    all = all.filter((p) => {
      const name = String(p.name || '').toLowerCase()
      const email = String(p.email || '').toLowerCase()
      const phone = String(p.phone || '').toLowerCase()
      return name.includes(searchParam) || email.includes(searchParam) || phone.includes(searchParam)
    })
  }

  const total = all.length
  const start = (page - 1) * limit
  // Strip any legacy inline X-ray payloads from list responses; new X-rays live
  // under `patientXrays/{patientId}` and are loaded on GET /:id.
  const patients = all.slice(start, start + limit).map(({ xrayUrl, xrays, ...patient }) => patient)

  return res.json({
    data: patients,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  })
}))

// GET /api/patients/directory — lightweight id/name list without pagination cap
router.get('/directory', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (_req, res) => {
  const all = await db.patient.findMany({ orderBy: { name: 'asc' } })
  return res.json({
    total: all.length,
    data: all.map((p) => ({ id: p.id, name: p.name })),
  })
}))

// POST /api/patients
router.post('/', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = patientFormSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const created = await db.patient.create({
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      dateOfBirth: parsed.data.dateOfBirth,
      address: parsed.data.address ?? '',
      notes: parsed.data.notes ?? '',
    },
  })

  await db.tooth.createMany({
    data: PERMANENT_TEETH.map((toothNumber) => ({
      patientId: created.id,
      toothNumber,
      status: TOOTH_STATUSES.HEALTHY,
      notes: null,
    })),
  })

  return res.status(201).json(created)
}))

// GET /api/patients/:id
router.get('/:id', authenticate, requirePatientAccess((req) => req.params.id), withErrors(async (req, res) => {
  const { id } = req.params
  const [patient, xraySnap] = await Promise.all([
    db.patient.findUnique({ where: { id } }),
    rtdb.ref(`patientXrays/${id}`).once('value'),
  ])
  if (!patient) return res.status(404).json({ error: 'Patient not found' })

  const xrays = xraySnap.exists()
    ? normalizeXrayList(xraySnap.val(), null)
    : normalizeXrayList(patient.xrays, patient.xrayUrl)

  const { xrayUrl: _legacyUrl, ...rest } = patient
  return res.json({ ...rest, xrays })
}))

// PUT /api/patients/:id
router.put('/:id', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = patientFormSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const updated = await db.patient.update({
    where: { id },
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      dateOfBirth: parsed.data.dateOfBirth,
      address: parsed.data.address ?? '',
      notes: parsed.data.notes ?? '',
      updatedAt: new Date(),
    },
  })

  if (parsed.data.name !== existing.name) {
    const linkedUser = await db.user.findUnique({ where: { patientRef: id } })
    if (linkedUser) {
      await db.user.update({ where: { id: linkedUser.id }, data: { name: parsed.data.name } })
      clearUserCache(linkedUser.id)
    }
  }

  return res.json(updated)
}))

// PUT /api/patients/:id/notes
router.put('/:id/notes', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = patientNotesSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const updated = await db.patient.update({
    where: { id },
    data: {
      notes: parsed.data.notes ?? '',
      updatedAt: new Date(),
    },
  })

  return res.json(updated)
}))

// PUT /api/patients/:id/xray
// Patient X-rays are an array of data URLs on `xrays` (max XRAY_LIMIT).
// `xrayData` appends, `removeXrayIndex` removes one, `removeXray` clears all.
// Legacy single-image `xrayUrl` patients are migrated to the array on first
// edit; the legacy key is then replaced.
const XRAY_LIMIT = 10

// Mutate the X-ray list for one patient per the parsed body. Returns
// { next } on success or { error } when the edit is invalid.
function applyXrayEdit(existing, { xrayData, removeXray, removeXrayIndex }) {
  // Guard against RTDB occasionally object-encoding stored arrays.
  const xrays = Array.isArray(existing.xrays)
    ? existing.xrays.filter(Boolean)
    : existing.xrays && typeof existing.xrays === 'object'
      ? Object.values(existing.xrays).filter(Boolean)
      : existing.xrayUrl
        ? [existing.xrayUrl]
        : []

  let next = [...xrays]
  if (removeXray) next = []
  if (removeXrayIndex !== undefined) {
    if (removeXrayIndex >= next.length) {
      return { error: 'Invalid X-ray index' }
    }
    next.splice(removeXrayIndex, 1)
  }
  if (xrayData) {
    if (next.length >= XRAY_LIMIT) {
      return { error: `X-ray attachments are limited to ${XRAY_LIMIT} images` }
    }
    next.push(xrayData)
  }
  return { next }
}

router.put('/:id/xray', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = patientXraySchema.safeParse(req.body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { xrayData, removeXray, removeXrayIndex } = parsed.data

  if (!xrayData && removeXrayIndex === undefined && !removeXray) {
    return res.status(400).json({ error: 'Nothing to update' })
  }

  const currentXrays = await readPatientXrays(id, existing)
  const edit = applyXrayEdit({ xrays: currentXrays }, { xrayData, removeXray, removeXrayIndex })
  if (edit.error) return res.status(400).json({ error: edit.error })

  // Persist X-rays in their own RTDB node so list queries on `patients` stay small,
  // and clear any legacy inline fields on the patient node.
  const [updated] = await Promise.all([
    db.patient.update({
      where: { id },
      data: {
        xrays: null,
        xrayUrl: null,
        updatedAt: new Date(),
      },
    }),
    rtdb.ref(`patientXrays/${id}`).set(edit.next.length ? edit.next : null),
  ])

  return res.json({ ...updated, xrays: edit.next })
}))

// DELETE /api/patients/:id
router.delete('/:id', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  await Promise.all([
    db.tooth.deleteMany({ where: { patientId: id } }),
    db.treatment.deleteMany({ where: { patientId: id } }),
    db.appointment.deleteMany({ where: { patientId: id } }),
    rtdb.ref(`patientXrays/${id}`).remove(),
  ])
  const linkedUser = await db.user.findUnique({ where: { patientRef: id } })
  if (linkedUser) {
    await db.user.update({ where: { id: linkedUser.id }, data: { patientRef: null } })
    clearUserCache(linkedUser.id)
  }
  await db.patient.delete({ where: { id } })

  return res.json({ success: true })
}))

module.exports = router
module.exports.applyXrayEdit = applyXrayEdit
module.exports.XRAY_LIMIT = XRAY_LIMIT
