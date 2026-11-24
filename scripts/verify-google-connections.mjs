import { createSign } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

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

async function request(fetcher, url, options) {
  try {
    const response = await fetcher(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) })
    if (!response.ok) return { ok: false, detail: `HTTP ${response.status}` }
    try {
      const body = await response.json()
      if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, detail: 'invalid response' }
      return { ok: true, body, detail: `HTTP ${response.status}` }
    } catch {
      return { ok: false, detail: 'invalid response' }
    }
  } catch {
    return { ok: false, detail: 'request failed' }
  }
}

export async function checkConnections({ credentials, propertyId, searchProperty, fetcher = fetch, now = new Date() }) {
  let jwt
  try {
    if (credentials?.type !== 'service_account' || !credentials.client_email || !credentials.private_key) throw new Error()
    jwt = assertion(credentials, now)
  } catch {
    return [{ name: 'GA4', ok: false, detail: 'invalid service account' },
      { name: 'Search Console', ok: false, detail: 'invalid service account' }]
  }
  const auth = await request(fetcher, tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  })
  if (!auth.ok || typeof auth.body.access_token !== 'string' || !auth.body.access_token) {
    const detail = auth.ok ? 'invalid authentication response' : `authentication ${auth.detail}`
    return [{ name: 'GA4', ok: false, detail }, { name: 'Search Console', ok: false, detail }]
  }
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.body.access_token}` }
  const endDate = new Date(now.getTime() - 86400000).toISOString().slice(0, 10)
  const startDate = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10)
  const calls = [
    {
      name: 'GA4',
      url: `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runRealtimeReport`,
      body: { dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }] },
    },
    {
      name: 'Search Console',
      url: `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(searchProperty)}/searchAnalytics/query`,
      body: { startDate, endDate, dimensions: ['date'], type: 'web' },
    },
  ]
  return Promise.all(calls.map(async call => {
    const result = await request(fetcher, call.url, { method: 'POST', headers, body: JSON.stringify(call.body) })
    return { name: call.name, ok: result.ok, detail: result.detail }
  }))
}

async function main() {
  const { GOOGLE_APPLICATION_CREDENTIALS: path, CARTA_GA4_PROPERTY_ID: propertyId,
    CARTA_SEARCH_CONSOLE_PROPERTY: searchProperty } = process.env
  if (!path || !/^\d+$/.test(propertyId || '') || !searchProperty) {
    console.error('Set GOOGLE_APPLICATION_CREDENTIALS, CARTA_GA4_PROPERTY_ID, and CARTA_SEARCH_CONSOLE_PROPERTY.')
    process.exitCode = 1
    return
  }
  let credentials
  try {
    credentials = JSON.parse(await readFile(path, 'utf8'))
  } catch {
    console.error('Cannot read service-account credentials.')
    process.exitCode = 1
    return
  }
  const results = await checkConnections({ credentials, propertyId, searchProperty })
  for (const result of results) console.log(`${result.name}: ${result.ok ? 'OK' : 'FAILED'} (${result.detail})`)
  if (results.some(result => !result.ok)) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
