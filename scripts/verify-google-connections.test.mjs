import assert from 'node:assert/strict'
import { generateKeyPairSync, verify } from 'node:crypto'
import test from 'node:test'
import { checkConnections } from './verify-google-connections.mjs'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const credentials = {
  type: 'service_account',
  client_email: 'probe@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
}
const propertyId = '565766126'
const searchProperty = 'https://cms-ream.southneuhof.tech/'
const now = new Date('2026-11-25T00:00:00Z')

function mockGoogle(gaStatus = 200, searchStatus = 200) {
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    if (url === 'https://oauth2.googleapis.com/token') {
      const parts = options.body.get('assertion').split('.')
      assert(verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, Buffer.from(parts[2], 'base64url')))
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url'))
      assert.equal(payload.iss, credentials.client_email)
      assert.equal(payload.aud, url)
      assert.deepEqual(payload.scope.split(' '), [
        'https://www.googleapis.com/auth/analytics.readonly',
        'https://www.googleapis.com/auth/webmasters.readonly',
      ])
      return Response.json({ access_token: 'test-token' })
    }
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    if (url === `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runRealtimeReport`) {
      assert.deepEqual(JSON.parse(options.body), { dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }] })
      return Response.json({}, { status: gaStatus })
    }
    assert.equal(url, `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(searchProperty)}/searchAnalytics/query`)
    assert.deepEqual(JSON.parse(options.body), {
      startDate: '2026-11-18', endDate: '2026-11-24', dimensions: ['date'], type: 'web',
    })
    return Response.json({}, { status: searchStatus })
  }
  return { fetcher, calls }
}

test('accepts independent empty reports for the configured properties', async () => {
  const google = mockGoogle()
  const results = await checkConnections({ credentials, propertyId, searchProperty, fetcher: google.fetcher, now })
  assert.deepEqual(results, [
    { name: 'GA4', ok: true, detail: 'HTTP 200' },
    { name: 'Search Console', ok: true, detail: 'HTTP 200' },
  ])
  assert.equal(google.calls.length, 3)
})

test('reports one denied property while still checking the other', async () => {
  const google = mockGoogle(403)
  const results = await checkConnections({ credentials, propertyId, searchProperty, fetcher: google.fetcher, now })
  assert.deepEqual(results, [
    { name: 'GA4', ok: false, detail: 'HTTP 403' },
    { name: 'Search Console', ok: true, detail: 'HTTP 200' },
  ])
  assert.equal(google.calls.length, 3)
})

test('does not call either API when service-account authentication fails', async () => {
  let calls = 0
  const results = await checkConnections({ credentials, propertyId, searchProperty, now, fetcher: async () => {
    calls++
    return Response.json({ error: 'secret should not be reported' }, { status: 401 })
  } })
  assert.equal(calls, 1)
  assert.deepEqual(results, [
    { name: 'GA4', ok: false, detail: 'authentication HTTP 401' },
    { name: 'Search Console', ok: false, detail: 'authentication HTTP 401' },
  ])
})
