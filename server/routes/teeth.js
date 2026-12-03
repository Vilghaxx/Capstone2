const { Router } = require('express')
const { db } = require('../db')
const { authenticate, requireRole, requirePatientAccess, withErrors } = require('../middleware')
const { toothUpdateSchema, handleValidationError } = require('../validate').default
const { ROLES, isToothNumber } = require('../constants')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const router = Router()

const XRAY_DIR = path.join(__dirname, '..', '..', 'public', 'xrays')
if (!fs.existsSync(XRAY_DIR)) fs.mkdirSync(XRAY_DIR, { recursive: true })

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

  const { status, notes, treatmentPlan, xrayData, xrayFilename, removeXray } = parsed.data

  let xrayUrl
  if (xrayData) {
    const safePatientId = String(patientId).replace(/[^a-zA-Z0-9_-]/g, '')
    if (!safePatientId) return res.status(400).json({ error: 'Invalid patient ID' })
    const ext = (xrayFilename || '').match(/\.(png|jpe?g|webp)$/i)?.[0]?.toLowerCase() || '.png'
    const fname = `tooth_${safePatientId}_${toothNumberNum}_${crypto.randomBytes(6).toString('hex')}${ext}`
    const targetPath = path.resolve(XRAY_DIR, fname)
    if (!targetPath.startsWith(path.resolve(XRAY_DIR) + path.sep)) {
      return res.status(400).json({ error: 'Invalid X-ray filename' })
    }
    const base64 = xrayData.replace(/^data:image\/\w+;base64,/, '')
    fs.writeFileSync(targetPath, Buffer.from(base64, 'base64'))
    xrayUrl = `/xrays/${fname}`
  }

  const updateData = {
    status,
    updatedAt: new Date(),
  }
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
      notes: notes ?? null,
      treatmentPlan: treatmentPlan ?? null,
      xrayUrl: xrayUrl ?? null,
    },
  })

  return res.json(tooth)
}))

module.exports = router
