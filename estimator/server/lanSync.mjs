/**
 * LAN sync server — same Wi‑Fi sync without Netlify.
 *
 * Serves:
 *   GET/PUT /api/sync      (Authorization: Bearer <sync-code>)
 *   GET     /api/version   latest built APK version + build time
 *   GET     /download/hw-estimator.apk   the installable app
 *   static files from dist/ when present (optional web UI)
 *
 * Usage:
 *   npm run sync:server
 * Then on phone/tablet: Settings → Cloud Sync →
 *   Cloud site URL = http://<this-pc-ip>:8787
 *   Sync code = same secret on every device
 */
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { mkdir, readFile, writeFile, readdir, unlink } from 'node:fs/promises'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PORT = Number(process.env.HW_SYNC_PORT ?? 8787)
const SALT = process.env.HW_SYNC_SALT ?? 'local-lan-sync-salt'
const DATA_DIR = path.join(ROOT, '.sync-data')
const DIST_DIR = path.join(ROOT, 'dist')
const PKG_PATH = path.join(ROOT, 'package.json')
/** Stable alias so older clients / fallbacks never hit the HTML SPA. */
const APK_ALIAS_PATH = '/download/hw-estimator.apk'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
}

/** Fresh each call so a rebuilt APK is visible without restarting the server. */
function apkInfo() {
  const version = JSON.parse(readFileSync(PKG_PATH, 'utf8')).version ?? '0.0.0'
  const filename = `HW-Estimator-${version}.apk`
  const filePath = path.join(ROOT, 'releases', filename)
  const buildTime = existsSync(filePath) ? statSync(filePath).mtimeMs : 0
  return {
    version,
    filename,
    filePath,
    downloadPath: `/download/${filename}`,
    buildTime,
  }
}

function storageKey(token) {
  return createHash('sha256').update(`${SALT}:${token}`).digest('hex')
}

function send(res, status, body, extraHeaders = {}) {
  const headers = { ...CORS, ...extraHeaders }
  if (body === null || body === undefined) {
    res.writeHead(status, headers)
    res.end()
    return
  }
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  headers['Content-Type'] =
    headers['Content-Type'] ?? 'application/json; charset=utf-8'
  res.writeHead(status, headers)
  res.end(text)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function lanAddresses() {
  const out = []
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family === 'IPv4' && !info.internal) out.push(info.address)
    }
  }
  return out
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const map = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.json': 'application/json',
  }
  return map[ext] ?? 'application/octet-stream'
}

async function serveStatic(req, res, urlPath) {
  if (!existsSync(DIST_DIR)) {
    send(res, 404, {
      error: 'No web build found. Run npm run build, or use only /api/sync.',
    })
    return
  }

  let rel = decodeURIComponent(urlPath.split('?')[0])
  if (rel === '/') rel = '/index.html'
  const filePath = path.normalize(path.join(DIST_DIR, rel))
  if (!filePath.startsWith(DIST_DIR)) {
    send(res, 403, { error: 'Forbidden' })
    return
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    // SPA fallback
    const index = path.join(DIST_DIR, 'index.html')
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...CORS })
    createReadStream(index).pipe(res)
    return
  }

  res.writeHead(200, { 'Content-Type': contentType(filePath), ...CORS })
  createReadStream(filePath).pipe(res)
}

const MAX_SYNC_BACKUPS = 20

async function backupSyncFile(file) {
  if (!existsSync(file)) return
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backup = `${file}.${stamp}.bak`
  const current = await readFile(file, 'utf8')
  await writeFile(backup, current, 'utf8')

  const base = path.basename(file)
  const dir = path.dirname(file)
  const backups = (await readdir(dir))
    .filter((name) => name.startsWith(`${base}.`) && name.endsWith('.bak'))
    .sort()
  const extra = backups.length - MAX_SYNC_BACKUPS
  for (let i = 0; i < extra; i += 1) {
    await unlink(path.join(dir, backups[i]))
  }
}

async function handleSync(req, res) {
  if (req.method === 'OPTIONS') {
    send(res, 204, null)
    return
  }

  const token =
    (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
  if (token.length < 8) {
    send(res, 401, { error: 'Sync code must be at least 8 characters.' })
    return
  }

  await mkdir(DATA_DIR, { recursive: true })
  const file = path.join(DATA_DIR, `${storageKey(token)}.json`)

  if (req.method === 'GET') {
    if (!existsSync(file)) {
      send(res, 200, 'null')
      return
    }
    const data = await readFile(file, 'utf8')
    send(res, 200, data, {
      'Content-Type': 'application/json; charset=utf-8',
    })
    return
  }

  if (req.method === 'PUT') {
    const body = await readBody(req)
    if (!body) {
      send(res, 400, { error: 'Empty body' })
      return
    }
    // Keep prior cloud copies so a bad merge can be restored.
    await backupSyncFile(file)
    await writeFile(file, body, 'utf8')
    send(res, 200, { ok: true })
    return
  }

  send(res, 405, { error: 'Method not allowed' })
}

function serveVersion(res) {
  const apk = apkInfo()
  send(res, 200, {
    version: apk.version,
    buildTime: apk.buildTime,
    apkAvailable: apk.buildTime > 0,
    apkUrl: apk.downloadPath,
  })
}

function serveApk(res) {
  const apk = apkInfo()
  if (!existsSync(apk.filePath)) {
    send(res, 404, { error: 'APK not built yet. Run npm run android:apk.' })
    return
  }
  const size = statSync(apk.filePath).size
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${apk.filename}"`,
    'Content-Length': size,
    ...CORS,
  })
  createReadStream(apk.filePath).pipe(res)
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`)
    if (url.pathname === '/api/sync') {
      await handleSync(req, res)
      return
    }
    if (url.pathname === '/api/version') {
      serveVersion(res)
      return
    }
    if (
      url.pathname === apkInfo().downloadPath ||
      url.pathname === APK_ALIAS_PATH
    ) {
      serveApk(res)
      return
    }
    // Never return the SPA HTML for a mistaken .apk URL — that causes
    // Android "Parse Error" when the tablet tries to install the file.
    if (url.pathname.toLowerCase().endsWith('.apk')) {
      const apk = apkInfo()
      send(res, 404, {
        error: `APK not found. Expected ${apk.downloadPath} (run npm run android:apk).`,
      })
      return
    }
    await serveStatic(req, res, url.pathname)
  } catch (err) {
    console.error(err)
    send(res, 500, { error: 'Server error' })
  }
})

server.listen(PORT, '0.0.0.0', () => {
  const lans = lanAddresses()
  const apk = apkInfo()
  console.log('')
  console.log('HW Estimator LAN sync server')
  console.log(`  Local:   http://127.0.0.1:${PORT}`)
  for (const ip of lans) {
    console.log(`  Wi‑Fi:   http://${ip}:${PORT}`)
  }
  console.log('')
  console.log('On phone/tablet app → Settings → Cloud Sync:')
  console.log(
    `  Cloud site URL:  http://${lans[0] ?? 'YOUR-PC-IP'}:${PORT}`,
  )
  console.log('  Sync code:       same 8+ character code on every device')
  console.log('')
  console.log(
    `App updates: ${existsSync(apk.filePath) ? `APK ready (v${apk.version})` : 'run npm run android:apk to publish an update'}`,
  )
  console.log(`Data folder: ${DATA_DIR}`)
})
