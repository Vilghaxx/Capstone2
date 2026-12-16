const { Router } = require('express')
const fs = require('fs')
const path = require('path')
const { db, rtdb } = require('../db')
const { authenticate, clearUserCache, requireRole, requirePatientAccess, withErrors } = require('../middleware')
const { ACTIVE_SLOT_STATUSES, releaseSlotLock } = require('../slot-locks')
const {
  patientFormSchema,
  patientNotesSchema,
  patientVitalsSchema,
  patientIntakeDetailsSchema,
  intraoralExamSchema,
  informedConsentSchema,
  paperConsentSchema,
  patientXraySchema,
  patientImageSchema,
  handleValidationError,
} = require('../validate').default
const { PAGINATION_DEFAULTS, ROLES, PERMANENT_TEETH, TOOTH_STATUSES } = require('../constants')

const XRAY_DIR = path.resolve(__dirname, '..', '..', 'public', 'xrays')

function removeToothXrayFile(xrayUrl) {
  if (typeof xrayUrl !== 'string' || !xrayUrl.startsWith('/xrays/')) return
  const safeName = path.basename(xrayUrl)
  const filePath = path.resolve(XRAY_DIR, safeName)
  if (!filePath.startsWith(XRAY_DIR + path.sep)) return
  try {
    fs.unlinkSync(filePath)
  } catch (err) {
    if (err?.code !== 'ENOENT') console.warn('[xray cleanup]', err.message)
  }
}

const router = Router()

function normalizeXrayList(raw, legacyUrl) {
  if (Array.isArray(raw)) return raw.filter(Boolean)
  if (raw && typeof raw === 'object') return Object.values(raw).filter(Boolean)
  if (legacyUrl) return [legacyUrl]
  return []
}

const IMAGE_CATEGORY_CONFIG = {
  xray: { rtdbNode: 'patientXrays', responseField: 'xrays', label: 'X-ray' },
  'pre-op': { rtdbNode: 'patientPreOp', responseField: 'preOpImages', label: 'Pre-Op' },
  'post-op': { rtdbNode: 'patientPostOp', responseField: 'postOpImages', label: 'Post-Op' },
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

  const normalizedEmail = parsed.data.email.trim().toLowerCase()
  const duplicate = await db.patient.findUnique({ where: { email: normalizedEmail } })
  if (duplicate) {
    return res.status(409).json({ error: 'A patient with this email address already exists.' })
  }

  const created = await db.patient.create({
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: normalizedEmail,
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
  const [patient, xraySnap, preOpSnap, postOpSnap] = await Promise.all([
    db.patient.findUnique({ where: { id } }),
    rtdb.ref(`patientXrays/${id}`).once('value'),
    rtdb.ref(`patientPreOp/${id}`).once('value'),
    rtdb.ref(`patientPostOp/${id}`).once('value'),
  ])
  if (!patient) return res.status(404).json({ error: 'Patient not found' })

  const xrays = xraySnap.exists()
    ? normalizeXrayList(xraySnap.val(), null)
    : normalizeXrayList(patient.xrays, patient.xrayUrl)
  const preOpImages = preOpSnap.exists() ? normalizeXrayList(preOpSnap.val(), null) : []
  const postOpImages = postOpSnap.exists() ? normalizeXrayList(postOpSnap.val(), null) : []

  const { xrayUrl: _legacyUrl, ...rest } = patient
  return res.json({ ...rest, xrays, preOpImages, postOpImages })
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

  const normalizedEmail = parsed.data.email.trim().toLowerCase()
  if (normalizedEmail !== String(existing.email || '').trim().toLowerCase()) {
    const duplicate = await db.patient.findUnique({ where: { email: normalizedEmail } })
    if (duplicate && duplicate.id !== id) {
      return res.status(409).json({ error: 'A patient with this email address already exists.' })
    }
  }

  const updated = await db.patient.update({
    where: { id },
    data: {
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: normalizedEmail,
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

// PUT /api/patients/:id/exam — dentist-only intraoral screening checklists
router.put('/:id/exam', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { id } = req.params
  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = intraoralExamSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const updated = await db.patient.update({
    where: { id },
    data: {
      intraoralExam: {
        ...parsed.data,
        updatedAt: new Date().toISOString(),
        updatedBy: req.user.name,
      },
      updatedAt: new Date(),
    },
  })

  return res.json(updated)
}))

// PUT /api/patients/:id/vitals — staff vitals & patient number
router.put('/:id/vitals', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const { id } = req.params
  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = patientVitalsSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { patientNo, ...vitals } = parsed.data
  const updated = await db.patient.update({
    where: { id },
    data: {
      patientNo: patientNo ?? '',
      vitals: {
        ...vitals,
        updatedAt: new Date().toISOString(),
        updatedBy: req.user.name,
      },
      updatedAt: new Date(),
    },
  })

  return res.json(updated)
}))

// PUT /api/patients/:id/intake — demographics & medical/dental history (staff or patient self)
router.put('/:id/intake', authenticate, requirePatientAccess((req) => req.params.id), withErrors(async (req, res) => {
  const { id } = req.params
  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = patientIntakeDetailsSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { medicalHistory, ...demographics } = parsed.data
  const updateData = {
    ...demographics,
    updatedAt: new Date(),
  }
  if (medicalHistory !== undefined) {
    updateData.medicalHistory = {
      ...medicalHistory,
      updatedAt: new Date().toISOString(),
    }
    if (medicalHistory.hasAllergies && medicalHistory.allergyDetails) {
      updateData.allergies = medicalHistory.allergyDetails.slice(0, 100)
    }
  }

  const updated = await db.patient.update({
    where: { id },
    data: updateData,
  })

  return res.json(updated)
}))

// PUT /api/patients/:id/consent — patient-only digital informed consent signature
router.put('/:id/consent', authenticate, requireRole(ROLES.PATIENT), withErrors(async (req, res) => {
  const { id } = req.params
  if (!req.user.patientRef || req.user.patientRef !== id) {
    return res.status(403).json({ error: 'You can only sign your own informed consent' })
  }

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = informedConsentSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const updated = await db.patient.update({
    where: { id },
    data: {
      informedConsent: {
        acknowledgedClauses: Array.from(new Set(parsed.data.acknowledgedClauses)),
        signedBy: parsed.data.signedBy.trim(),
        relationship: parsed.data.relationship || 'Patient',
        signedAt: new Date().toISOString(),
        signedByUserId: req.user.sub,
      },
      updatedAt: new Date(),
    },
  })

  return res.json(updated)
}))

// PUT /api/patients/:id/consent/countersign — dentist countersigns after patient has signed
router.put('/:id/consent/countersign', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { id } = req.params
  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const ack = Array.isArray(existing.informedConsent?.acknowledgedClauses)
    ? existing.informedConsent.acknowledgedClauses
    : existing.informedConsent?.acknowledgedClauses && typeof existing.informedConsent.acknowledgedClauses === 'object'
      ? Object.values(existing.informedConsent.acknowledgedClauses)
      : []

  if (!existing.informedConsent?.signedAt || new Set(ack).size < 10) {
    return res.status(400).json({
      error: 'The patient must digitally sign all 10 informed consent clauses before the dentist can countersign.',
    })
  }

  const updated = await db.patient.update({
    where: { id },
    data: {
      informedConsent: {
        ...existing.informedConsent,
        dentistCountersignedBy: req.user.name,
        dentistCountersignedById: req.user.sub,
        dentistCountersignedAt: new Date().toISOString(),
      },
      updatedAt: new Date(),
    },
  })

  return res.json(updated)
}))

// PUT /api/patients/:id/consent/paper — staff records walk-in physical paper consent (distinct from digital signature)
router.put('/:id/consent/paper', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const { id } = req.params
  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = paperConsentSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const updated = await db.patient.update({
    where: { id },
    data: {
      paperConsent: {
        onFile: parsed.data.onFile,
        signedDate: parsed.data.signedDate ?? '',
        notes: parsed.data.notes ?? '',
        recordedBy: req.user.name,
        recordedAt: new Date().toISOString(),
      },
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

  let txError = null
  let nextList = []
  await rtdb.ref(`patientXrays/${id}`).transaction((raw) => {
    const currentXrays = raw !== null && raw !== undefined
      ? normalizeXrayList(raw, null)
      : normalizeXrayList(existing.xrays, existing.xrayUrl)
    const edit = applyXrayEdit({ xrays: currentXrays }, { xrayData, removeXray, removeXrayIndex })
    if (edit.error) {
      txError = edit.error
      return
    }
    txError = null
    nextList = edit.next
    return edit.next.length ? edit.next : null
  })
  if (txError) return res.status(400).json({ error: txError })

  // Clear any legacy inline fields on the patient node.
  const updated = await db.patient.update({
    where: { id },
    data: {
      xrays: null,
      xrayUrl: null,
      updatedAt: new Date(),
    },
  })

  return res.json({ ...updated, xrays: nextList })
}))

// PUT /api/patients/:id/images — Pre-Op, Post-Op, or X-ray attachments (max 10 per category)
router.put('/:id/images', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const parsed = patientImageSchema.safeParse(req.body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { category, imageData, removeIndex, removeAll } = parsed.data
  if (!imageData && removeIndex === undefined && !removeAll) {
    return res.status(400).json({ error: 'Nothing to update' })
  }

  const config = IMAGE_CATEGORY_CONFIG[category]
  let txError = null
  let nextList = []
  await rtdb.ref(`${config.rtdbNode}/${id}`).transaction((raw) => {
    const current = raw !== null && raw !== undefined
      ? normalizeXrayList(raw, null)
      : category === 'xray'
        ? normalizeXrayList(existing.xrays, existing.xrayUrl)
        : []
    const edit = applyXrayEdit(
      { xrays: current },
      { xrayData: imageData, removeXray: removeAll, removeXrayIndex: removeIndex }
    )
    if (edit.error) {
      txError = edit.error.replace(/X-ray/g, config.label)
      return
    }
    txError = null
    nextList = edit.next
    return edit.next.length ? edit.next : null
  })
  if (txError) return res.status(400).json({ error: txError })

  const updateFields = { updatedAt: new Date() }
  if (category === 'xray') {
    updateFields.xrays = null
    updateFields.xrayUrl = null
  }

  const updated = await db.patient.update({ where: { id }, data: updateFields })

  return res.json({ ...updated, [config.responseField]: nextList })
}))

// DELETE /api/patients/:id
router.delete('/:id', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.patient.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Patient not found' })

  const [patientAppts, patientTeeth] = await Promise.all([
    db.appointment.findMany({ where: { patientId: id } }),
    db.tooth.findMany({ where: { patientId: id } }),
  ])

  const activeAppts = patientAppts.filter((a) => ACTIVE_SLOT_STATUSES.includes(a.status))
  await Promise.all(activeAppts.map((a) => releaseSlotLock(a.date, a.time, a.id)))
  for (const t of patientTeeth) {
    if (t.xrayUrl) removeToothXrayFile(t.xrayUrl)
  }

  await Promise.all([
    db.tooth.deleteMany({ where: { patientId: id } }),
    db.treatment.deleteMany({ where: { patientId: id } }),
    db.appointment.deleteMany({ where: { patientId: id } }),
    rtdb.ref(`patientXrays/${id}`).remove(),
    rtdb.ref(`patientPreOp/${id}`).remove(),
    rtdb.ref(`patientPostOp/${id}`).remove(),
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
