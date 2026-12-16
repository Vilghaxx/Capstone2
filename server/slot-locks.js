const { rtdb } = require('./db')
const { APPOINTMENT_STATUSES } = require('./constants')

const ACTIVE_SLOT_STATUSES = [APPOINTMENT_STATUSES.PENDING, APPOINTMENT_STATUSES.SCHEDULED]

function dateToYmd(value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

function slotLockKey(date, time) {
  const ymd = dateToYmd(date)
  return `${ymd}_${String(time).replace(':', '-')}`
}

async function acquireSlotLock(date, time, holderId) {
  const ref = rtdb.ref(`appointmentSlots/${slotLockKey(date, time)}`)
  const { committed } = await ref.transaction((current) => {
    if (current === null || current === holderId) return holderId
    return
  })
  return committed
}

async function releaseSlotLock(date, time, holderId) {
  const key = slotLockKey(date, time)
  if (!key || key.startsWith('_')) return
  const ref = rtdb.ref(`appointmentSlots/${key}`)
  await ref.transaction((current) => {
    if (!holderId || current === holderId) return null
    return current
  }).catch(() => {})
}

module.exports = {
  ACTIVE_SLOT_STATUSES,
  dateToYmd,
  slotLockKey,
  acquireSlotLock,
  releaseSlotLock,
}
