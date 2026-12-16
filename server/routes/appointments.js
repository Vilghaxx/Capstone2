const { Router } = require('express')
const { db, rtdb } = require('../db')
const { authenticate, requireRole, withErrors } = require('../middleware')
const { appointmentFormSchema, appointmentUpdateSchema, patientAppointmentUpdateSchema, handleValidationError } = require('../validate').default
const { APPOINTMENT_STATUSES, ROLES } = require('../constants')
const { sendAppointmentScheduledEmail } = require('../mailer')
const { ACTIVE_SLOT_STATUSES, dateToYmd, slotLockKey, acquireSlotLock, releaseSlotLock } = require('../slot-locks')

const REQUIRED_MEDICAL_HISTORY_KEYS = [
  'goodHealth',
  'underTreatment',
  'seriousIllness',
  'hospitalized',
  'takingMedication',
  'hasAllergies',
  'consumesAlcohol',
  'smokes',
  'difficultExtraction',
]

function getMissingProfileRequirements(patient) {
  const missing = []
  if (!String(patient?.name || '').trim()) {
    missing.push({ key: 'name', tab: 'basic', label: 'Full name' })
  }
  if (!String(patient?.phone || '').trim()) {
    missing.push({ key: 'phone', tab: 'basic', label: 'Mobile phone number' })
  }
  if (!String(patient?.dateOfBirth || '').trim()) {
    missing.push({ key: 'dateOfBirth', tab: 'basic', label: 'Date of birth' })
  }
  if (!String(patient?.address || '').trim()) {
    missing.push({ key: 'address', tab: 'basic', label: 'Home address' })
  }
  if (!String(patient?.sex || '').trim()) {
    missing.push({ key: 'sex', tab: 'history', label: 'Sex' })
  }
  if (
    !String(patient?.emergencyContactName || '').trim() ||
    !String(patient?.emergencyContactPhone || '').trim()
  ) {
    missing.push({ key: 'emergencyContact', tab: 'history', label: 'Emergency contact name and mobile number' })
  }
  const mh = patient?.medicalHistory ?? {}
  const unanswered = REQUIRED_MEDICAL_HISTORY_KEYS.filter((k) => typeof mh[k] !== 'boolean')
  if (unanswered.length > 0) {
    missing.push({ key: 'medicalHistory', tab: 'history', label: 'Medical history screening (9 Yes/No questions)' })
  }
  const consent = patient?.informedConsent
  const ack = Array.isArray(consent?.acknowledgedClauses)
    ? consent.acknowledgedClauses
    : consent?.acknowledgedClauses && typeof consent.acknowledgedClauses === 'object'
      ? Object.values(consent.acknowledgedClauses)
      : []
  if (!consent?.signedAt || !consent?.signedBy || ack.length < 10) {
    missing.push({ key: 'informedConsent', tab: 'consent', label: 'Signed Informed Consent' })
  }
  return missing
}

function clinicTodayYmd(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function clinicMaxBookingYmd(daysAhead = 30, now = new Date()) {
  const future = new Date(now.getTime() + daysAhead * 86_400_000)
  return clinicTodayYmd(future)
}

function isAppointmentInPast(appointment, now = new Date()) {
  const ymd = dateToYmd(appointment.date)
  if (!ymd) return false
  return ymd < clinicTodayYmd(now)
}

function isClinicSlotInPast(ymd, time, now = new Date()) {
  if (!ymd || !time) return false
  const start = new Date(`${ymd}T${time}:00${CLINIC_UTC_OFFSET}`)
  if (Number.isNaN(start.getTime())) return false
  return start.getTime() <= now.getTime()
}

async function hasSlotConflict(date, time, excludeId) {
  const start = new Date(date)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 86_400_000)
  const appts = await db.appointment.findMany({
    where: {
      date: { gte: start, lt: end },
      time,
      status: { in: ACTIVE_SLOT_STATUSES },
    },
  })
  return excludeId
    ? appts.some(a => a.id !== excludeId)
    : appts.length > 0
}

// Patient cancellations close 2 hours before the appointment start.
// Stored dates are UTC midnight while times are clinic wall-clock (UTC+8).
const CANCELLATION_CUTOFF_MS = 2 * 60 * 60 * 1000
const CLINIC_UTC_OFFSET = '+08:00'

function isCancellationClosed(appointment, now = Date.now()) {
  const date = appointment.date instanceof Date ? appointment.date : new Date(appointment.date)
  if (Number.isNaN(date.getTime()) || !appointment.time) return false
  const start = new Date(`${date.toISOString().slice(0, 10)}T${appointment.time}:00${CLINIC_UTC_OFFSET}`)
  if (Number.isNaN(start.getTime())) return false
  return now >= start.getTime() - CANCELLATION_CUTOFF_MS
}

const router = Router()

// GET /api/appointments?status=&date=
router.get('/', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const status = (req.query.status || '').trim() || undefined
  const date = (req.query.date || '').trim() || undefined

  const where = {}

  if (req.user.role === ROLES.PATIENT) {
    if (!req.user.patientRef) return res.json([])
    where.patientId = req.user.patientRef
  }

  if (status) {
    where.status = status
  }

  if (date) {
    const startOfDay = new Date(`${date}T00:00:00.000Z`)
    if (Number.isNaN(startOfDay.getTime())) {
      return res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' })
    }
    const startOfNextDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000)
    where.date = { gte: startOfDay, lt: startOfNextDay }
  }

  const appointments = await db.appointment.findMany({
    where,
    orderBy: { date: 'asc' },
  })

  return res.json(appointments)
}))

const SCHEDULE_VISIBLE_STATUSES = new Set([
  APPOINTMENT_STATUSES.SCHEDULED,
  APPOINTMENT_STATUSES.COMPLETED,
])

// GET /api/schedule?date=YYYY-MM-DD — public time-slot view for patients
router.get('/schedule', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const date = (req.query.date || '').trim()
  if (!date) return res.status(400).json({ error: 'date query parameter is required.' })

  const startOfDay = new Date(`${date}T00:00:00.000Z`)
  if (Number.isNaN(startOfDay.getTime())) {
    return res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' })
  }
  const startOfNextDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000)

  const appointments = await db.appointment.findMany({
    where: {
      date: { gte: startOfDay, lt: startOfNextDay },
    },
    orderBy: { time: 'asc' },
  })

  const visible = appointments.filter(a => SCHEDULE_VISIBLE_STATUSES.has(a.status))
  // Time slots blocked by pending appointments (hide entirely from schedule board)
  const blockedSlots = new Set(
    appointments
      .filter(a => a.status === APPOINTMENT_STATUSES.PENDING)
      .map(a => a.time)
  )

  if (req.user.role === ROLES.PATIENT) {
    return res.json({
      appointments: visible.map(a => ({ id: a.id, time: a.time, type: a.type, status: a.status })),
      blockedSlots: Array.from(blockedSlots),
    })
  }

  return res.json({
    appointments: visible,
    blockedSlots: Array.from(blockedSlots),
  })
}))

// POST /api/appointments
router.post('/', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  const parsed = appointmentFormSchema.safeParse(body)
  if (!parsed.success) {
    return handleValidationError(res, parsed.error)
  }
  const data = parsed.data

  let patientId
  let status

  if (req.user.role === ROLES.PATIENT) {
    if (!req.user.patientRef) {
      return res.status(400).json({ error: 'Patient account is not linked to a patient record.' })
    }
    patientId = req.user.patientRef
    status = APPOINTMENT_STATUSES.PENDING
  } else {
    patientId = data.patientId
    status = data.status || APPOINTMENT_STATUSES.SCHEDULED
  }

  const parsedDate = new Date(data.date)
  if (Number.isNaN(parsedDate.getTime())) {
    return res.status(400).json({ error: 'Invalid date format.' })
  }

  const bookingYmd = dateToYmd(parsedDate)
  if (req.user.role === ROLES.PATIENT) {
    if (bookingYmd < clinicTodayYmd() || isClinicSlotInPast(bookingYmd, data.time)) {
      return res.status(400).json({
        error: 'Appointments cannot be booked in the past.',
      })
    }
    if (bookingYmd > clinicMaxBookingYmd(30)) {
      return res.status(400).json({
        error: 'Appointments can only be booked up to 30 days in advance.',
      })
    }
  }

  const patient = await db.patient.findUnique({ where: { id: patientId } })
  if (!patient) return res.status(404).json({ error: 'Patient not found' })

  if (req.user.role === ROLES.PATIENT) {
    const missing = getMissingProfileRequirements(patient)
    if (missing.length > 0) {
      return res.status(400).json({
        error: `Please complete your profile before booking: ${missing.map((m) => m.label).join(', ')}.`,
        missingFields: missing,
      })
    }
  }

  const activeAppts = await db.appointment.findMany({
    where: {
      patientId,
      status: { in: ACTIVE_SLOT_STATUSES },
    },
  })
  if (activeAppts.length >= 3) {
    return res.status(400).json({
      error: 'You can have at most 3 active appointments at a time.',
    })
  }

  const needsLock = ACTIVE_SLOT_STATUSES.includes(status)
  const tempLockId = `pending_${req.user.sub}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  if (needsLock) {
    const locked = await acquireSlotLock(parsedDate, data.time, tempLockId)
    if (!locked) {
      return res.status(400).json({ error: 'This time slot is already taken.' })
    }
  }

  try {
    if (needsLock && await hasSlotConflict(parsedDate, data.time)) {
      await releaseSlotLock(parsedDate, data.time, tempLockId)
      return res.status(400).json({
        error: 'This time slot is already taken.',
      })
    }

    const created = await db.appointment.create({
      data: {
        patientId,
        date: parsedDate,
        time: data.time,
        type: data.type,
        status,
        notes: data.notes ?? '',
        paymentMethod: data.paymentMethod ?? 'pay',
        hmoCompany: data.hmoCompany ?? '',
        hmoProvider: data.hmoProvider ?? '',
        hmoInsuranceNo: data.hmoInsuranceNo ?? '',
        hmoAccountNo: data.hmoAccountNo ?? '',
        hmoBirthDate: data.hmoBirthDate ?? '',
        createdBy: req.user.sub,
      },
    })

    if (needsLock) {
      await rtdb.ref(`appointmentSlots/${slotLockKey(parsedDate, data.time)}`).set(created.id)
    }

    return res.status(201).json(created)
  } catch (err) {
    if (needsLock) await releaseSlotLock(parsedDate, data.time, tempLockId)
    throw err
  }
}))

// GET /api/appointments/:id
router.get('/:id', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const { id } = req.params

  const appointment = await db.appointment.findUnique({ where: { id } })
  if (!appointment) return res.status(404).json({ error: 'Appointment not found' })

  if (req.user.role === ROLES.PATIENT && appointment.patientId !== req.user.patientRef) {
    return res.status(403).json({ error: 'You can only view your own appointments' })
  }

  return res.json(appointment)
}))

// PUT /api/appointments/:id
router.put('/:id', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.appointment.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Appointment not found' })

  const body = req.body
  if (!body || Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'Invalid JSON body' })
  }

  // Patient branch: own appointments only, restricted fields
  if (req.user.role === ROLES.PATIENT) {
    if (existing.patientId !== req.user.patientRef) {
      return res.status(403).json({ error: 'You can only modify your own appointments' })
    }

    const parsed = patientAppointmentUpdateSchema.safeParse(body)
    if (!parsed.success) return handleValidationError(res, parsed.error)

    const { status, notes, time, type, date } = parsed.data
    const editingFields = date !== undefined || time !== undefined || type !== undefined || notes !== undefined
    const cancelling = status === APPOINTMENT_STATUSES.CANCELLED

    // Editing fields requires pending status
    if (editingFields && existing.status !== APPOINTMENT_STATUSES.PENDING) {
      return res.status(403).json({ error: 'Only pending appointments can be edited' })
    }
    // Cancelling requires pending or scheduled
    if (cancelling && ![APPOINTMENT_STATUSES.PENDING, APPOINTMENT_STATUSES.SCHEDULED].includes(existing.status)) {
      return res.status(403).json({ error: 'This appointment cannot be cancelled at this stage' })
    }
    // Cancelling closes 2 hours before the appointment start
    if (cancelling && isCancellationClosed(existing)) {
      return res.status(403).json({ error: 'Appointments can no longer be cancelled within 2 hours of the scheduled time' })
    }

    const data = {}
    if (notes !== undefined) data.notes = notes
    if (time !== undefined) data.time = time
    if (type !== undefined) data.type = type
    if (date !== undefined) {
      const parsedDate = new Date(date)
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ error: 'Invalid date format.' })
      }
      const newYmd = dateToYmd(parsedDate)
      if (newYmd < clinicTodayYmd()) {
        return res.status(400).json({ error: 'Appointments cannot be rescheduled into the past.' })
      }
      if (newYmd > clinicMaxBookingYmd(30)) {
        return res.status(400).json({ error: 'Appointments can only be booked up to 30 days in advance.' })
      }
      data.date = parsedDate
    }
    if (status !== undefined) data.status = status

    const slotDate = date ?? existing.date
    const slotTime = time ?? existing.time
    const slotYmd = dateToYmd(slotDate)
    const slotChanged = slotLockKey(slotDate, slotTime) !== slotLockKey(existing.date, existing.time)
    const nextStatus = status ?? existing.status
    const nextActive = ACTIVE_SLOT_STATUSES.includes(nextStatus)

    if ((date !== undefined || time !== undefined) && nextActive) {
      if (slotYmd < clinicTodayYmd() || isClinicSlotInPast(slotYmd, slotTime)) {
        return res.status(400).json({ error: 'Appointments cannot be rescheduled into the past.' })
      }
    }

    if (Object.keys(data).length === 0) {
      return res.json(existing)
    }

    let acquiredNewLock = false
    if (slotChanged && nextActive) {
      const locked = await acquireSlotLock(slotDate, slotTime, id)
      if (!locked || await hasSlotConflict(slotDate, slotTime, id)) {
        if (locked) await releaseSlotLock(slotDate, slotTime, id)
        return res.status(400).json({
          error: 'This time slot is already taken.',
        })
      }
      acquiredNewLock = true
    }

    try {
      const updated = await db.appointment.update({ where: { id }, data })
      if (slotChanged || !nextActive) {
        await releaseSlotLock(existing.date, existing.time, id)
      }
      return res.json(updated)
    } catch (err) {
      if (acquiredNewLock) await releaseSlotLock(slotDate, slotTime, id)
      throw err
    }
  }

  // Staff branch (DENTIST / ASSISTANT)
  const parsed = appointmentUpdateSchema.safeParse(body)
  if (!parsed.success) return handleValidationError(res, parsed.error)

  const { status, notes, time, type, date } = parsed.data

  const data = {}
  if (status !== undefined) data.status = status
  if (notes !== undefined) data.notes = notes
  if (time !== undefined) data.time = time
  if (type !== undefined) data.type = type
  if (date !== undefined) {
    const parsedDate = new Date(date)
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format.' })
    }
    data.date = parsedDate
  }

  const slotDate = date ?? existing.date
  const slotTime = time ?? existing.time
  const slotChanged = slotLockKey(slotDate, slotTime) !== slotLockKey(existing.date, existing.time)
  const nextStatus = status ?? existing.status
  const wasActive = ACTIVE_SLOT_STATUSES.includes(existing.status)
  const nextActive = ACTIVE_SLOT_STATUSES.includes(nextStatus)

  if (Object.keys(data).length === 0) {
    return res.json(existing)
  }

  let acquiredNewLock = false
  if ((slotChanged || (!wasActive && nextActive)) && nextActive) {
    const locked = await acquireSlotLock(slotDate, slotTime, id)
    if (!locked || await hasSlotConflict(slotDate, slotTime, id)) {
      if (locked) await releaseSlotLock(slotDate, slotTime, id)
      return res.status(400).json({
        error: 'This time slot is already taken.',
      })
    }
    acquiredNewLock = true
  }

  let updated
  try {
    updated = await db.appointment.update({
      where: { id },
      data,
    })
  } catch (err) {
    if (acquiredNewLock) await releaseSlotLock(slotDate, slotTime, id)
    throw err
  }
  if (wasActive && (slotChanged || !nextActive)) {
    await releaseSlotLock(existing.date, existing.time, id)
  }

  // Notify the patient when a pending request is approved. Email failures
  // must not fail the approval itself.
  if (status === APPOINTMENT_STATUSES.SCHEDULED && existing.status !== APPOINTMENT_STATUSES.SCHEDULED) {
    db.patient
      .findUnique({ where: { id: updated.patientId } })
      .then((patient) => sendAppointmentScheduledEmail(patient, updated))
      .then((result) => {
        if (result?.messageId) console.log(`[mail] appointment scheduled email sent (${result.messageId})`)
        else if (result?.skipped) console.warn(`[mail] appointment scheduled email skipped: ${result.skipped}`)
      })
      .catch((err) => console.error('[mail] appointment scheduled email failed:', err.message))
  }

  return res.json(updated)
}))

// DELETE /api/appointments — bulk delete (history)
router.delete('/', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  let patientId

  if (req.user.role === ROLES.PATIENT) {
    if (!req.user.patientRef) return res.status(400).json({ error: 'Patient account is not linked to a patient record.' })
    patientId = req.user.patientRef
  } else {
    patientId = req.query.patientId
    if (!patientId) return res.status(400).json({ error: 'patientId query parameter is required.' })
  }

  const allForPatient = await db.appointment.findMany({
    where: { patientId },
  })
  const deletable = allForPatient.filter(
    (a) =>
      [APPOINTMENT_STATUSES.COMPLETED, APPOINTMENT_STATUSES.CANCELLED, APPOINTMENT_STATUSES.NO_SHOW].includes(a.status) ||
      isAppointmentInPast(a)
  )

  if (deletable.length === 0) return res.json({ deleted: 0 })

  await db.appointment.deleteMany({
    where: { id: { in: deletable.map((a) => a.id) } },
  })
  await Promise.all(deletable.map((a) => releaseSlotLock(a.date, a.time, a.id)))

  return res.json({ deleted: deletable.length })
}))

// DELETE /api/appointments/:id
router.delete('/:id', authenticate, requireRole(ROLES.DENTIST, ROLES.ASSISTANT, ROLES.PATIENT), withErrors(async (req, res) => {
  const { id } = req.params

  const existing = await db.appointment.findUnique({ where: { id } })
  if (!existing) return res.status(404).json({ error: 'Appointment not found' })

  if (req.user.role === ROLES.PATIENT) {
    if (existing.patientId !== req.user.patientRef) {
      return res.status(403).json({ error: 'You can only delete your own appointments.' })
    }
    if (ACTIVE_SLOT_STATUSES.includes(existing.status) && !isAppointmentInPast(existing)) {
      return res.status(403).json({ error: 'Only past appointments can be deleted.' })
    }
  }

  await db.appointment.delete({ where: { id } })
  await releaseSlotLock(existing.date, existing.time, existing.id)

  return res.json({ success: true })
}))

module.exports = router
module.exports.isCancellationClosed = isCancellationClosed
