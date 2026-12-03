const jwt = require('jsonwebtoken')

const DEV_FALLBACK_SECRET = 'radiograph-dev-secret-change-in-production'
const JWT_SECRET = process.env.JWT_SECRET || DEV_FALLBACK_SECRET
const JWT_EXPIRES_IN = '7d'

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEV_FALLBACK_SECRET)) {
  throw new Error('JWT_SECRET environment variable must be set to a strong secret in production')
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch {
    return null
  }
}

module.exports = {
  signToken,
  verifyToken,
  JWT_SECRET,
}
