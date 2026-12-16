require('dotenv').config()
const express = require('express')
const cors = require('cors')
const path = require('path')
const fs = require('fs')

process.on('uncaughtException', (err) => {
  console.error('[FATAL] Uncaught exception:', err)
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled rejection:', reason)
})

const authRoutes = require('./routes/auth')
const patientRoutes = require('./routes/patients')
const appointmentRoutes = require('./routes/appointments')
const billingRoutes = require('./routes/billing')
const treatmentRoutes = require('./routes/treatments')
const teethRoutes = require('./routes/teeth')
const { authenticate, canAccessPatient } = require('./middleware')
const { startKeepAlive } = require('./keep-alive')

const app = express()
const PORT = process.env.PORT || 3001

const standaloneDir = path.join(__dirname, '..', '.next', 'standalone')
const staticDir = path.join(standaloneDir, '.next', 'static')
const publicDir = path.join(standaloneDir, 'public')
const indexPath = path.join(standaloneDir, '.next', 'server', 'app', 'index.html')

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

app.use(cors(
  allowedOrigins.length > 0
    ? {
        origin(origin, callback) {
          if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
          return callback(new Error('Not allowed by CORS'))
        },
        credentials: true,
      }
    : undefined
))
app.use(express.json({ limit: '5mb' }))

app.get('/api', (_req, res) => {
  res.json({ message: 'Hello, world!' })
})

app.use('/api/auth', authRoutes)
app.use('/api/patients', patientRoutes)
app.use('/api/appointments', appointmentRoutes)
app.use('/api/billing', billingRoutes)
app.use('/api/treatments', treatmentRoutes)
app.use('/api/teeth', teethRoutes)

const xraysDir = path.resolve(__dirname, '..', 'public', 'xrays')
app.use('/xrays', authenticate)
app.get('/xrays/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename || '')
  const match = safeName.match(/^tooth_([a-zA-Z0-9_-]+)_\d+_[a-f0-9]+\.(png|jpe?g|webp)$/i)
  if (!match) return res.status(404).json({ error: 'X-ray not found' })
  if (!canAccessPatient(req.user, match[1])) {
    return res.status(403).json({ error: 'Insufficient permissions' })
  }
  const filePath = path.resolve(xraysDir, safeName)
  if (!filePath.startsWith(xraysDir + path.sep) || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'X-ray not found' })
  }
  res.setHeader('Cache-Control', 'private, max-age=3600')
  return res.sendFile(filePath)
})
app.use('/xrays', (_req, res) => res.status(404).json({ error: 'X-ray not found' }))

if (fs.existsSync(staticDir)) {
  app.use('/_next/static', express.static(staticDir, { maxAge: '1y', immutable: true }))
}
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir, { maxAge: '1h' }))
}

app.get('*', (req, res) => {
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath)
  } else {
    res.status(404).send('Not found')
  }
})

app.use((err, _req, res, _next) => {
  if (err?.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Not allowed by CORS' })
  }
  const status = err?.status || err?.statusCode
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return res.status(status).json({ error: err.message || 'Bad request' })
  }
  console.error('[SERVER ERROR]', err)
  return res.status(500).json({ error: 'Internal server error' })
})

let stopKeepAlive = () => {}
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Dental System running on http://0.0.0.0:${PORT}`)
  stopKeepAlive = startKeepAlive()
})
server.on('close', () => stopKeepAlive())
server.timeout = 60_000
server.keepAliveTimeout = 60_000
