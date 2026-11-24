import { pathToFileURL } from 'node:url'
import { googleRequest, readServiceAccount, serviceAccountToken } from '../apps/apostrophe/lib/analytics/google-auth.js'

export async function checkConnections({ credentials, propertyId, searchProperty, fetcher = fetch, now = new Date() }) {
  const auth = await serviceAccountToken(credentials, fetcher, now)
  if (!auth.ok) return [
    { name: 'GA4', ok: false, detail: auth.detail },
    { name: 'Search Console', ok: false, detail: auth.detail },
  ]
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` }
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
    const result = await googleRequest(fetcher, call.url, { method: 'POST', headers, body: JSON.stringify(call.body) })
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
    credentials = await readServiceAccount(path)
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
