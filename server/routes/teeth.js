const { Router } = require('express')
const { db, rtdb } = require('../db')
const { authenticate, requireRole, requirePatientAccess, withErrors } = require('../middleware')
const { toothUpdateSchema, toothBulkUpdateSchema, handleValidationError } = require('../validate').default
const { ROLES, isToothNumber } = require('../constants')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const router = Router()

const XRAY_DIR = path.resolve(__dirname, '..', '..', 'public', 'xrays')
if (!fs.existsSync(XRAY_DIR)) fs.mkdirSync(XRAY_DIR, { recursive: true })

function removeToothXrayFile(xrayUrl) {
  if (typeof xrayUrl !== 'string' || !xrayUrl.startsWith('/xrays/')) return
  const safeName = path.basename(xrayUrl)
  const filePath = path.resolve(XRAY_DIR, safeName)
  if (!filePath.startsWith(XRAY_DIR + path.sep)) return
  try {
    fs.unlinkSync(filePath)
  } catch (err) {
    if (err?.code !== 'ENOENT') console.warn('[tooth xray cleanup]', err.message)
  }
}

// GET /api/teeth/:patientId
router.get('/:patientId', authenticate, requirePatientAccess((req) => req.params.patientId), withErrors(async (req, res) => {
  const { patientId } = req.params

  const teeth = await db.tooth.findMany({
    where: { patientId },
    orderBy: { toothNumber: 'asc' },
  })

  return res.json(teeth)
}))

// GET /api/teeth/:patientId/:toothNumber
router.get('/:patientId/:toothNumber', authenticate, requirePatientAccess((req) => req.params.patientId), withErrors(async (req, res) => {
  const { patientId, toothNumber } = req.params
  const toothNumberNum = Number(toothNumber)
  if (!isToothNumber(toothNumberNum)) {
    return res.status(404).json({ error: 'Invalid tooth number' })
  }

  const tooth = await db.tooth.findUnique({
    where: { patientId_toothNumber: { patientId, toothNumber: toothNumberNum } },
  })

  if (!tooth) return res.status(404).json({ error: 'Tooth not found' })
  return res.json(tooth)
}))

// PUT /api/teeth/:patientId/bulk — dentist-only bulk arch/group status update
router.put('/:patientId/bulk', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { patientId } = req.params

  const patient = await db.patient.findUnique({ where: { id: patientId } })
  if (!patient) return res.status(404).json({ error: 'Patient not found' })

  const parsed = toothBulkUpdateSchema.safeParse(req.body ?? {})
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { toothNumbers, status, conditionCode, notes } = parsed.data
  const uniqueNumbers = Array.from(new Set(toothNumbers))

  const existingTeeth = await db.tooth.findMany({ where: { patientId } })
  const existingByNumber = new Map(existingTeeth.map((t) => [t.toothNumber, t]))

  const nowIso = new Date().toISOString()
  const updates = {}
  const updatedRecords = []

  for (const num of uniqueNumbers) {
    const existing = existingByNumber.get(num)
    if (existing) {
      const next = {
        ...existing,
        status,
        updatedAt: nowIso,
      }
      if (conditionCode !== undefined) next.conditionCode = conditionCode ?? null
      if (notes !== undefined) next.notes = notes ?? null
      updates[`teeth/${existing.id}`] = next
      updatedRecords.push(next)
    } else {
      const newId = rtdb.ref('teeth').push().key
      const created = {
        id: newId,
        patientId,
        toothNumber: num,
        status,
        conditionCode: conditionCode ?? null,
        notes: notes ?? null,
        treatmentPlan: null,
        xrayUrl: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      updates[`teeth/${newId}`] = created
      updatedRecords.push(created)
    }
  }

  if (Object.keys(updates).length > 0) {
    await rtdb.ref().update(updates)
  }

  return res.json({ updatedCount: updatedRecords.length, teeth: updatedRecords })
}))

// PUT /api/teeth/:patientId/:toothNumber
router.put('/:patientId/:toothNumber', authenticate, requireRole(ROLES.DENTIST), withErrors(async (req, res) => {
  const { patientId, toothNumber } = req.params
  const toothNumberNum = Number(toothNumber)
  if (!isToothNumber(toothNumberNum)) {
    return res.status(404).json({ error: 'Invalid tooth number' })
  }

  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = toothUpdateSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const patient = await db.patient.findUnique({ where: { id: patientId } })
  if (!patient) return res.status(404).json({ error: 'Patient not found' })

  const existingTooth = await db.tooth.findUnique({
    where: { patientId_toothNumber: { patientId, toothNumber: toothNumberNum } },
  })

  const { status, conditionCode, surfaces, notes, treatmentPlan, xrayData, xrayFilename, removeXray } = parsed.data

  let xrayUrl
  if (xrayData) {
    const safePatientId = String(patientId).replace(/[^a-zA-Z0-9_-]/g, '')
    if (!safePatientId) return res.status(400).json({ error: 'Invalid patient ID' })
    const ext = (xrayFilename || '').match(/\.(png|jpe?g|webp)$/i)?.[0]?.toLowerCase() || '.png'
    const fname = `tooth_${safePatientId}_${toothNumberNum}_${crypto.randomBytes(6).toString('hex')}${ext}`
    const targetPath = path.resolve(XRAY_DIR, fname)
    if (!targetPath.startsWith(XRAY_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid X-ray filename' })
    }
    const base64 = xrayData.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
    fs.writeFileSync(targetPath, Buffer.from(base64, 'base64'))
    xrayUrl = `/xrays/${fname}`
  }

  const normalizedSurfaces = surfaces !== undefined
    ? Array.from(new Set(surfaces))
    : undefined

  const updateData = {
    status,
    updatedAt: new Date(),
  }
  if (conditionCode !== undefined) updateData.conditionCode = conditionCode ?? null
  if (normalizedSurfaces !== undefined) updateData.surfaces = normalizedSurfaces.length ? normalizedSurfaces : null
  if (notes !== undefined) updateData.notes = notes ?? null
  if (treatmentPlan !== undefined) updateData.treatmentPlan = treatmentPlan ?? null
  if (removeXray) updateData.xrayUrl = null
  if (xrayUrl) updateData.xrayUrl = xrayUrl

  const tooth = await db.tooth.upsert({
    where: { patientId_toothNumber: { patientId, toothNumber: toothNumberNum } },
    update: updateData,
    create: {
      patientId,
      toothNumber: toothNumberNum,
      status,
      conditionCode: conditionCode ?? null,
      surfaces: normalizedSurfaces && normalizedSurfaces.length ? normalizedSurfaces : null,
      notes: notes ?? null,
      treatmentPlan: treatmentPlan ?? null,
      xrayUrl: xrayUrl ?? null,
    },
  })

  if (existingTooth?.xrayUrl && (removeXray || (xrayUrl && xrayUrl !== existingTooth.xrayUrl))) {
    removeToothXrayFile(existingTooth.xrayUrl)
  }

  return res.json(tooth)
}))

module.exports = router
