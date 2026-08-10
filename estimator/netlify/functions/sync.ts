import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import type { Config } from '@netlify/functions'

const STORE_NAME = 'hw-estimator-sync'
/** One Netlify site = one shop. Key is derived from server env only. */
const SHOP_KEY_SEED = 'shop'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
}

function shopStorageKey(): string {
  const salt = process.env.HW_SYNC_SALT ?? 'change-me-in-netlify-env'
  return createHash('sha256').update(`${salt}:${SHOP_KEY_SEED}`).digest('hex')
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

function estimateCount(raw: string): number {
  try {
    const parsed = JSON.parse(raw) as { estimates?: unknown }
    return Array.isArray(parsed.estimates) ? parsed.estimates.length : -1
  } catch {
    return -1
  }
}

function savedAt(raw: string): number {
  try {
    const parsed = JSON.parse(raw) as { savedAt?: number }
    return typeof parsed.savedAt === 'number' ? parsed.savedAt : 0
  } catch {
    return 0
  }
}

/**
 * If the new shop key is empty, recover the richest legacy blob (old sync-code
 * keys) and copy it onto the shop key so devices keep seeing all jobs.
 */
async function readShopSnapshot(
  store: ReturnType<typeof getStore>,
  key: string,
): Promise<string | null> {
  const existing = await store.get(key, { type: 'text' })
  if (existing) return existing

  try {
    const { blobs } = await store.list()
    let best: { raw: string; count: number; savedAt: number } | null = null
    for (const blob of blobs) {
      if (blob.key === key) continue
      const raw = await store.get(blob.key, { type: 'text' })
      if (!raw) continue
      const count = estimateCount(raw)
      if (count < 0) continue
      const at = savedAt(raw)
      if (
        !best ||
        count > best.count ||
        (count === best.count && at > best.savedAt)
      ) {
        best = { raw, count, savedAt: at }
      }
    }
    if (!best) return null
    await store.set(key, best.raw)
    return best.raw
  } catch {
    return null
  }
}

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  const store = getStore(STORE_NAME)
  const key = shopStorageKey()

  if (req.method === 'GET') {
    const data = await readShopSnapshot(store, key)
    if (!data) return jsonResponse(null)
    return new Response(data, {
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    })
  }

  if (req.method === 'PUT') {
    const body = await req.text()
    if (!body) return jsonResponse({ error: 'Empty body' }, 400)
    await store.set(key, body)
    return jsonResponse({ ok: true })
  }

  return jsonResponse({ error: 'Method not allowed' }, 405)
}

export const config: Config = {
  path: '/api/sync',
}
