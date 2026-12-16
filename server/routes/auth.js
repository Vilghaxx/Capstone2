const { Router } = require('express')
const { db } = require('../db')
const { signToken } = require('../auth')
const { googleCredentialSchema, profileUpdateSchema, handleValidationError } = require('../validate').default
const { ROLES, TOOTH_STATUSES, PERMANENT_TEETH } = require('../constants')
const { authenticate, clearUserCache, withErrors } = require('../middleware')
const { OAuth2Client } = require('google-auth-library')

const router = Router()

function parseEmailList(raw) {
  return new Set(
    String(raw || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  )
}

async function resolveNewUserRole(email) {
  const dentistEmails = parseEmailList(process.env.DENTIST_EMAILS)
  const assistantEmails = parseEmailList(process.env.ASSISTANT_EMAILS)
  const normalizedEmail = String(email || '').trim().toLowerCase()

  if (dentistEmails.size > 0 || assistantEmails.size > 0) {
    if (dentistEmails.has(normalizedEmail)) return ROLES.DENTIST
    if (assistantEmails.has(normalizedEmail)) return ROLES.ASSISTANT
    return ROLES.PATIENT
  }

  if (process.env.NODE_ENV === 'production') {
    console.warn('[auth] DENTIST_EMAILS/ASSISTANT_EMAILS not set — falling back to registration-order roles')
  }
  const userCount = await db.user.count()
  if (userCount === 0) return ROLES.DENTIST
  if (userCount === 1) return ROLES.ASSISTANT
  return ROLES.PATIENT
}

function authResponse(user) {
  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    name: user.name,
    patientRef: user.patientRef ?? null,
  }
  return {
    token: signToken(payload),
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      patientRef: user.patientRef ?? null,
    },
  }
}

async function generateUniqueUsername(email) {
  const baseUsername = email.split('@')[0].replace(/[^a-zA-Z0-9_-]/g, '_') || 'user'
  let username = baseUsername
  let suffix = 0
  while (await db.user.findUnique({ where: { username } })) {
    suffix++
    username = `${baseUsername}${suffix}`
  }
  return username
}

// POST /api/auth/google
router.post('/google', withErrors(async (req, res) => {
  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = googleCredentialSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim()
  if (!googleClientId) {
    console.error('[google auth] GOOGLE_CLIENT_ID is not configured')
    return res.status(503).json({ error: 'Google sign-in is not configured' })
  }

  let googlePayload
  try {
    const client = new OAuth2Client(googleClientId)
    const ticket = await client.verifyIdToken({
      idToken: parsed.data.credential,
      audience: googleClientId,
    })
    googlePayload = ticket.getPayload()
  } catch (err) {
    console.error('[google auth]', err.message)
    return res.status(401).json({ error: 'Invalid Google credential' })
  }

  if (!googlePayload?.email_verified || !googlePayload?.email) {
    return res.status(401).json({ error: 'Google email not verified' })
  }

  const email = String(googlePayload.email).trim().toLowerCase()
  const name = String(googlePayload.name || email.split('@')[0] || 'Patient').trim()
  const googleId = googlePayload.sub

  // Returning Google user → log in directly
  const existingByGoogleId = await db.user.findUnique({ where: { googleId } })
  if (existingByGoogleId) {
    return res.json(authResponse(existingByGoogleId))
  }

  // Lookup: patient(email) → link to existing user (only if unlinked) or
  // attach a new patient user account to the staff-created patient record.
  const existingPatient = await db.patient.findUnique({ where: { email } })
  if (existingPatient) {
    const linkedUser = await db.user.findUnique({ where: { patientRef: existingPatient.id } })
    if (linkedUser) {
      if (linkedUser.googleId && linkedUser.googleId !== googleId) {
        return res.status(409).json({
          error: 'This email is already linked to another Google account.',
        })
      }
      const user = await db.user.update({
        where: { id: linkedUser.id },
        data: { googleId, email: linkedUser.email || email },
      })
      clearUserCache(user.id)
      return res.json(authResponse(user))
    }

    const role = await resolveNewUserRole(email)
    if (role === ROLES.PATIENT) {
      const username = await generateUniqueUsername(email)
      const newUser = await db.user.create({
        data: {
          username,
          role: ROLES.PATIENT,
          name: existingPatient.name || name,
          email,
          googleId,
          patientRef: existingPatient.id,
        },
      })
      return res.status(201).json(authResponse(newUser))
    }
  }

  const role = await resolveNewUserRole(email)
  const username = await generateUniqueUsername(email)

  if (role === ROLES.DENTIST || role === ROLES.ASSISTANT) {
    const newUser = await db.user.create({
      data: { username, role, name, email, googleId },
    })
    return res.status(201).json(authResponse(newUser))
  }

  // Patient: create user + patient record + teeth
  const result = await db.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: { username, role: ROLES.PATIENT, name, email, googleId },
    })

    const newPatient = await tx.patient.create({
      data: { name, email, phone: '', dateOfBirth: '', address: '' },
    })

    await tx.user.update({
      where: { id: newUser.id },
      data: { patientRef: newPatient.id },
    })

    const teethData = PERMANENT_TEETH.map((toothNumber) => ({
      patientId: newPatient.id,
      toothNumber,
      status: TOOTH_STATUSES.HEALTHY,
      notes: null,
    }))
    await tx.tooth.createMany({ data: teethData })

    return { user: { ...newUser, patientRef: newPatient.id }, patient: newPatient }
  })

  return res.status(201).json(authResponse(result.user))
}))

// GET /api/auth/me
router.get('/me', authenticate, withErrors(async (req, res) => {
  const user = await db.user.findUnique({ where: { id: req.user.sub } })
  if (!user) return res.status(401).json({ error: 'User no longer exists' })

  return res.json({
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
      patientRef: user.patientRef ?? null,
    },
  })
}))

// GET /api/auth/profile — patient's own profile
router.get('/profile', authenticate, withErrors(async (req, res) => {
  if (req.user.role !== ROLES.PATIENT) {
    return res.status(403).json({ error: 'Only patient accounts can access this endpoint' })
  }

  const patient = await db.patient.findUnique({ where: { id: req.user.patientRef } })
  if (!patient) return res.status(404).json({ error: 'Patient profile not found' })

  return res.json({ patient })
}))

// PUT /api/auth/profile — patient updates own profile
router.put('/profile', authenticate, withErrors(async (req, res) => {
  if (req.user.role !== ROLES.PATIENT) {
    return res.status(403).json({ error: 'Only patient accounts can access this endpoint' })
  }

  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = profileUpdateSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const existing = await db.patient.findUnique({ where: { id: req.user.patientRef } })
  if (!existing) return res.status(404).json({ error: 'Patient profile not found' })

  const {
    name,
    phone,
    email,
    dateOfBirth,
    address,
    allergies,
    specialCondition,
    medicalHistory,
    ...demographics
  } = parsed.data

  const updateData = {
    name,
    phone,
    // Keep the account's verified email immutable on self-service profile edits.
    email: existing.email || email,
    dateOfBirth,
    address: address ?? '',
    allergies: allergies ?? '',
    specialCondition: specialCondition ?? '',
  }
  for (const [k, v] of Object.entries(demographics)) {
    if (v !== undefined) updateData[k] = v
  }
  if (medicalHistory !== undefined) {
    updateData.medicalHistory = {
      ...medicalHistory,
      updatedAt: new Date().toISOString(),
    }
  }

  const updated = await db.patient.update({
    where: { id: req.user.patientRef },
    data: updateData,
  })

  // Sync name on user record so sidebar reflects change
  if (parsed.data.name !== req.user.name) {
    await db.user.update({
      where: { id: req.user.sub },
      data: { name: parsed.data.name },
    })
    clearUserCache(req.user.sub)
  }

  return res.json(updated)
}))

module.exports = router
