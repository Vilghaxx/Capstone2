const { Router } = require('express')
const { db, rtdb } = require('../db')
const { authenticate, requireRole, requirePatientAccess, withErrors } = require('../middleware')
const { paymentFormSchema, handleValidationError } = require('../validate').default
const { ROLES } = require('../constants')

const router = Router()

// GET /api/billing?status=&patientId=
router.get('/', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const status = req.query.status
  const patientId = req.query.patientId

  const where = {}

  if (status === 'paid') where.paid = true
  else if (status === 'unpaid') where.paid = false

  if (req.user.role === ROLES.PATIENT) {
    if (!req.user.patientRef) return res.json([])
    where.patientId = req.user.patientRef
  } else if (patientId) {
    where.patientId = patientId
  }

  const treatments = await db.treatment.findMany({
    where,
    orderBy: { date: 'desc' },
  })

  const patientIds = Array.from(new Set(treatments.map((t) => t.patientId)))
  const patients =
    patientIds.length > 0
      ? await db.patient.findMany({
          where: { id: { in: patientIds } },
          select: { id: true, name: true },
        })
      : []
  const patientMap = new Map(patients.map((p) => [p.id, p.name]))

  const data = treatments.map((t) => ({
    ...t,
    patientName: patientMap.get(t.patientId) ?? null,
  }))

  return res.json(data)
}))

function summarizeTreatments(treatments) {
  let totalRevenue = 0
  let collected = 0
  let paidCount = 0
  let unpaidCount = 0

  for (const t of treatments) {
    const cost = typeof t.cost === 'number' ? t.cost : 0
    totalRevenue += cost
    if (t.paid) {
      paidCount++
      collected += typeof t.paidAmount === 'number' ? Math.min(t.paidAmount, cost) : cost
    } else {
      unpaidCount++
      collected += typeof t.paidAmount === 'number' ? Math.min(t.paidAmount, cost) : 0
    }
  }

  const round2 = (n) => Math.round(n * 100) / 100
  const totalRounded = round2(totalRevenue)
  const collectedRounded = round2(collected)
  return {
    totalRevenue: totalRounded,
    collected: collectedRounded,
    unpaid: round2(Math.max(0, totalRounded - collectedRounded)),
    treatmentCount: treatments.length,
    paidCount,
    unpaidCount,
  }
}

// GET /api/billing/summary
router.get('/summary', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (_req, res) => {
  const treatments = await db.treatment.findMany()
  return res.json(summarizeTreatments(treatments))
}))

// GET /api/billing/:id  (patientId)
router.get('/:id', authenticate, requirePatientAccess((req) => req.params.id), withErrors(async (req, res) => {
  const patientId = req.params.id
  const treatments = await db.treatment.findMany({ where: { patientId }, orderBy: { date: 'desc' } })
  const s = summarizeTreatments(treatments)

  return res.json({
    data: treatments,
    summary: {
      totalCost: s.totalRevenue,
      paid: s.collected,
      unpaid: s.unpaid,
      count: s.treatmentCount,
    },
  })
}))

// PUT /api/billing/:id/pay
router.put('/:id/pay', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT), withErrors(async (req, res) => {
  const treatmentId = req.params.id

  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = paymentFormSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { paymentMethod, paidAmount } = parsed.data

  const precheck = await db.treatment.findUnique({ where: { id: treatmentId } })
  if (!precheck) return res.status(404).json({ error: 'Treatment not found' })

  let txError = null
  const { committed, snapshot } = await rtdb.ref(`treatments/${treatmentId}`).transaction((existing) => {
    if (!existing) return existing

    const cost = typeof existing.cost === 'number' ? existing.cost : 0
    const prevPaid = typeof existing.paidAmount === 'number'
      ? existing.paidAmount
      : existing.paid ? cost : 0

    if (existing.paid && prevPaid >= cost) {
      txError = { status: 400, error: 'Treatment is already fully paid' }
      return
    }

    const remaining = Math.max(0, Math.round((cost - prevPaid) * 100) / 100)
    if (paidAmount > remaining + 0.01) {
      txError = {
        status: 400,
        error: `Payment amount exceeds remaining balance of ${remaining.toFixed(2)}`,
      }
      return
    }

    txError = null
    const newTotalPaid = Math.round((prevPaid + paidAmount) * 100) / 100
    const isFullyPaid = newTotalPaid >= Math.max(0, cost - 0.005)
    const paidAtIso = new Date().toISOString()
    const existingPayments = Array.isArray(existing.payments)
      ? existing.payments
      : existing.payments && typeof existing.payments === 'object'
        ? Object.values(existing.payments)
        : []

    return {
      ...existing,
      id: existing.id || treatmentId,
      paid: isFullyPaid,
      paidAt: paidAtIso,
      paidBy: req.user.name,
      paymentMethod,
      paidAmount: isFullyPaid ? Math.min(newTotalPaid, cost) : newTotalPaid,
      payments: [
        ...existingPayments,
        {
          amount: paidAmount,
          paymentMethod,
          paidAt: paidAtIso,
          paidBy: req.user.name,
        },
      ],
      updatedAt: paidAtIso,
    }
  })

  if (txError) {
    return res.status(txError.status).json({ error: txError.error })
  }
  if (!committed || !snapshot?.exists()) {
    return res.status(404).json({ error: 'Treatment not found' })
  }

  return res.json({ id: treatmentId, ...snapshot.val() })
}))

module.exports = router
