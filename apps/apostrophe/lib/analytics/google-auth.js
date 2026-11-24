import { createSign } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const tokenUrl = 'https://oauth2.googleapis.com/token'
const scopes = [
  'https://www.googleapis.com/auth/analytics.readonly',
  'https://www.googleapis.com/auth/webmasters.readonly',
]

function assertion(credentials, now) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const issuedAt = Math.floor(now.getTime() / 1000)
  const header = { alg: 'RS256', typ: 'JWT' }
  if (credentials.private_key_id) header.kid = credentials.private_key_id
  const payload = {
    iss: credentials.client_email,
    scope: scopes.join(' '),
    aud: tokenUrl,
    iat: issuedAt,
    exp: issuedAt + 3600,
  }
  const input = `${encode(header)}.${encode(payload)}`
  const signature = createSign('RSA-SHA256').update(input).sign(credentials.private_key, 'base64url')
  return `${input}.${signature}`
}

export async function googleRequest(fetcher, url, options) {
  try {
    const response = await fetcher(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) })
    if (!response.ok) return { ok: false, detail: `HTTP ${response.status}`, status: response.status }
    try {
      const body = await response.json()
      if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, detail: 'invalid response' }
      return { ok: true, body, detail: `HTTP ${response.status}`, status: response.status }
    } catch {
      return { ok: false, detail: 'invalid response' }
    }
  } catch {
    return { ok: false, detail: 'request failed' }
  }
}

export async function serviceAccountToken(credentials, fetcher = fetch, now = new Date()) {
  let jwt
  try {
    if (credentials?.type !== 'service_account' || !credentials.client_email || !credentials.private_key) throw new Error()
    jwt = assertion(credentials, now)
  } catch {
    return { ok: false, detail: 'invalid service account' }
  }
  const auth = await googleRequest(fetcher, tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  })
  if (!auth.ok) return { ...auth, detail: `authentication ${auth.detail}` }
  if (typeof auth.body.access_token !== 'string' || !auth.body.access_token) {
    return { ok: false, detail: 'invalid authentication response' }
  }
  return { ok: true, token: auth.body.access_token }
}

export async function readServiceAccount(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}
