const { Router } = require('express')
const { db, rtdb } = require('../db')
const { authenticate, requireRole, requirePatientAccess, withErrors } = require('../middleware')
const { treatmentFormSchema, treatmentUpdateSchema, handleValidationError } = require('../validate').default
const { ROLES, TOOTH_STATUSES } = require('../constants')

const router = Router()

// POST /api/treatments
router.post('/', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = treatmentFormSchema.safeParse(body)
  if (!parsed.success) {
    return handleValidationError(res, parsed.error)
  }

  const { patientId, toothNumber, toothNumbers, scope, updateTeethStatus, procedure, medicines, notes, cost, followUpDate } = parsed.data

  const patient = await db.patient.findUnique({ where: { id: patientId } })
  if (!patient) return res.status(404).json({ error: 'Patient not found' })

  const resolvedTeeth = Array.isArray(toothNumbers) && toothNumbers.length > 0
    ? Array.from(new Set(toothNumbers))
    : toothNumber != null
      ? [toothNumber]
      : []

  const shouldTouchTeeth = resolvedTeeth.length > 0 && updateTeethStatus !== false
  const nowDate = new Date()
  const nowIso = nowDate.toISOString()
  const isZeroCost = cost <= 0

  const created = await db.treatment.create({
    data: {
      patientId,
      toothNumber: resolvedTeeth.length > 0 ? resolvedTeeth[0] : null,
      toothNumbers: resolvedTeeth.length > 0 ? resolvedTeeth : null,
      scope: scope ?? null,
      procedure,
      medicines: medicines ?? '',
      notes,
      cost,
      followUpDate: followUpDate ?? null,
      date: nowDate,
      dentistId: req.user.sub,
      dentistName: req.user.name,
      paid: isZeroCost,
      paidAmount: 0,
      ...(isZeroCost ? { paidAt: nowDate, paidBy: req.user.name, paymentMethod: 'none' } : {}),
    },
  })

  if (shouldTouchTeeth) {
    const existingTeeth = await db.tooth.findMany({ where: { patientId } })
    const existingByNumber = new Map(existingTeeth.map((t) => [t.toothNumber, t]))
    const updates = {}

    for (const num of resolvedTeeth) {
      const existingTooth = existingByNumber.get(num)
      if (existingTooth) {
        updates[`teeth/${existingTooth.id}`] = {
          ...existingTooth,
          status: TOOTH_STATUSES.TREATED,
          lastTreatment: procedure,
          lastTreatmentDate: nowIso,
          updatedAt: nowIso,
        }
      } else {
        const newId = rtdb.ref('teeth').push().key
        updates[`teeth/${newId}`] = {
          id: newId,
          patientId,
          toothNumber: num,
          status: TOOTH_STATUSES.TREATED,
          lastTreatment: procedure,
          lastTreatmentDate: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      await rtdb.ref().update(updates)
    }
  }

  return res.status(201).json(created)
}))

// GET /api/treatments/tooth/:patientId/:toothNumber
router.get('/tooth/:patientId/:toothNumber', authenticate, requirePatientAccess((req) => req.params.patientId), withErrors(async (req, res) => {
  const { patientId, toothNumber } = req.params
  const toothNum = Number(toothNumber)
  if (Number.isNaN(toothNum)) {
    return res.json([])
  }

  const allForPatient = await db.treatment.findMany({
    where: { patientId },
    orderBy: { date: 'desc' },
  })
  const treatments = allForPatient.filter((t) => {
    if (t.toothNumber === toothNum) return true
    if (Array.isArray(t.toothNumbers)) return t.toothNumbers.includes(toothNum)
    if (t.toothNumbers && typeof t.toothNumbers === 'object') {
      return Object.values(t.toothNumbers).includes(toothNum)
    }
    return false
  })

  return res.json(treatments)
}))

// GET /api/treatments/:id (patientId)
router.get('/:id', authenticate, requirePatientAccess((req) => req.params.id), withErrors(async (req, res) => {
  const patientId = req.params.id

  const treatments = await db.treatment.findMany({
    where: { patientId },
    orderBy: { date: 'desc' },
  })

  return res.json(treatments)
}))

// PUT /api/treatments/:id (treatment id)
router.put('/:id', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.treatment.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Treatment not found' })

  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = treatmentUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return handleValidationError(res, parsed.error)
  }

  const updateData = { ...parsed.data }
  if (parsed.data.cost !== undefined) {
    const existingCost = typeof existing.cost === 'number' ? existing.cost : 0
    const prevPaid = typeof existing.paidAmount === 'number'
      ? existing.paidAmount
      : existing.paid ? existingCost : 0
    const nextCost = parsed.data.cost
    const nextPaid = prevPaid >= Math.max(0, nextCost - 0.005)
    updateData.paid = nextPaid
    updateData.paidAmount = nextPaid ? Math.min(prevPaid, nextCost) : prevPaid
    if (nextPaid && !existing.paidAt) {
      updateData.paidAt = new Date()
    }
  }

  const updated = await db.treatment.update({
    where: { id },
    data: updateData,
  })

  return res.json(updated)
}))

module.exports = router
