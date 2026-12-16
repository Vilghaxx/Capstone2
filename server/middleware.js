const { verifyToken } = require('./auth')
const { ROLES } = require('./constants')
const { db } = require('./db')

// Short-lived cache (15s) so role/account revocations take effect promptly
// without hitting RTDB on every single request.
const USER_CACHE_TTL_MS = 15_000
const USER_CACHE_MAX_SIZE = 500
const userCache = new Map()

function clearUserCache(userId) {
  if (userId) userCache.delete(userId)
  else userCache.clear()
}

function pruneUserCache(nowMs) {
  for (const [key, entry] of userCache.entries()) {
    if (entry.expiresAt <= nowMs) userCache.delete(key)
  }
  while (userCache.size >= USER_CACHE_MAX_SIZE) {
    const oldestKey = userCache.keys().next().value
    if (oldestKey === undefined) break
    userCache.delete(oldestKey)
  }
}

async function resolveCurrentUser(payload) {
  const nowMs = Date.now()
  const cached = userCache.get(payload.sub)
  if (cached) {
    if (cached.expiresAt > nowMs) return cached.user
    userCache.delete(payload.sub)
  }
  const user = await db.user.findUnique({ where: { id: payload.sub } })
  if (user) {
    if (userCache.size >= USER_CACHE_MAX_SIZE) pruneUserCache(nowMs)
    userCache.set(payload.sub, { user, expiresAt: nowMs + USER_CACHE_TTL_MS })
  }
  return user
}

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization
  if (!authHeader) return res.status(401).json({ error: 'Authentication required' })
  const parts = authHeader.split(' ')
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ error: 'Authentication required' })
  }
  const payload = verifyToken(parts[1])
  if (!payload) return res.status(401).json({ error: 'Authentication required' })

  try {
    const freshUser = await resolveCurrentUser(payload)
    if (!freshUser) {
      return res.status(401).json({ error: 'User no longer exists' })
    }
    req.user = {
      ...payload,
      username: freshUser.username,
      role: freshUser.role,
      name: freshUser.name,
      patientRef: freshUser.patientRef ?? null,
    }
    return next()
  } catch (err) {
    console.error('[AUTH ERROR]', err)
    return res.status(503).json({ error: 'Authentication service unavailable' })
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' })
    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }
    next()
  }
}

function canAccessPatient(user, patientId) {
  if (!user || !patientId) return false
  if (user.role === ROLES.DENTIST || user.role === ROLES.ASSISTANT) return true
  return user.role === ROLES.PATIENT && Boolean(user.patientRef) && user.patientRef === patientId
}

function requirePatientAccess(getPatientId) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' })
    const patientId = getPatientId(req)
    if (!canAccessPatient(req.user, patientId)) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }
    next()
  }
}

function withErrors(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next)
    } catch (err) {
      console.error('[API ERROR]', err)
      const isProd = process.env.NODE_ENV === 'production'
      const message = !isProd && err instanceof Error ? err.message : 'Internal server error'
      res.status(500).json({ error: message })
    }
  }
}

module.exports = {
  authenticate,
  clearUserCache,
  requireRole,
  canAccessPatient,
  requirePatientAccess,
  withErrors,
}
