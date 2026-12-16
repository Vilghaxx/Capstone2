const DEFAULT_INTERVAL_MINUTES = 10
const REQUEST_TIMEOUT_MS = 15_000

function resolveTargetUrl(explicitUrl) {
  const raw = (explicitUrl || process.env.KEEP_ALIVE_URL || '').trim()
  if (raw) return raw

  const renderBase = (process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '')
  if (renderBase) return `${renderBase}/api`

  return ''
}

function resolveIntervalMs(explicitMinutes) {
  const parsed = Number(explicitMinutes ?? process.env.KEEP_ALIVE_INTERVAL_MINUTES)
  const minutes = Number.isFinite(parsed) && parsed >= 1 ? parsed : DEFAULT_INTERVAL_MINUTES
  return Math.round(minutes * 60_000)
}

async function pingOnce(url) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': 'dental-system-keep-alive' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    console.log(`[keep-alive] ${res.status} ${url}`)
    return res.ok
  } catch (err) {
    console.warn(`[keep-alive] ping failed (${url}):`, err?.message || err)
    return false
  }
}

/**
 * Starts a periodic self-ping to prevent Render free-tier idle spin-down.
 * Automatically activates when `KEEP_ALIVE_URL` or Render's `RENDER_EXTERNAL_URL`
 * is present (unless `KEEP_ALIVE_ENABLED=false`).
 */
function startKeepAlive({ url, intervalMinutes, unref = true } = {}) {
  if (String(process.env.KEEP_ALIVE_ENABLED || '').toLowerCase() === 'false') {
    return () => {}
  }

  const targetUrl = resolveTargetUrl(url)
  if (!targetUrl) {
    return () => {}
  }

  const intervalMs = resolveIntervalMs(intervalMinutes)
  console.log(`[keep-alive] scheduled every ${Math.round(intervalMs / 60_000)}m -> ${targetUrl}`)

  const timer = setInterval(() => {
    void pingOnce(targetUrl)
  }, intervalMs)

  if (unref && typeof timer.unref === 'function') {
    timer.unref()
  }

  return () => clearInterval(timer)
}

module.exports = {
  startKeepAlive,
  pingOnce,
  resolveTargetUrl,
}

// Allow running standalone: `node server/keep-alive.js https://your-app.onrender.com/api`
if (require.main === module) {
  const targetUrl = resolveTargetUrl(process.argv[2])
  if (!targetUrl) {
    console.error('[keep-alive] Provide a URL argument or set KEEP_ALIVE_URL / RENDER_EXTERNAL_URL')
    process.exit(1)
  }
  void pingOnce(targetUrl)
  const stop = startKeepAlive({ url: targetUrl, unref: false })
  const shutdown = () => {
    stop()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
