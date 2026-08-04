import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import type { Config } from '@netlify/functions'

const STORE_NAME = 'hw-estimator-sync'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
}

function storageKey(token: string): string {
  const salt = process.env.HW_SYNC_SALT ?? 'change-me-in-netlify-env'
  return createHash('sha256').update(`${salt}:${token}`).digest('hex')
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

export default async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  if (token.length < 8) {
    return jsonResponse({ error: 'Sync code must be at least 8 characters.' }, 401)
  }

  const store = getStore(STORE_NAME)
  const key = storageKey(token)

  if (req.method === 'GET') {
    const data = await store.get(key, { type: 'text' })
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
