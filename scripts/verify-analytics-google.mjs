import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const measurementId = process.env.CARTA_GA4_MEASUREMENT_ID
assert(/^G-[A-Z0-9]+$/.test(measurementId || ''), 'Set CARTA_GA4_MEASUREMENT_ID to the stream ID.')
const script = await readFile(new URL('../apps/site/public/ream-analytics.js', import.meta.url), 'utf8')
const pageLocation = 'https://ream.example/beranda'
const html = `<!doctype html><title>Public test</title><section data-ream-analytics data-measurement-id="${measurementId}" data-page-location="${pageLocation}" hidden>
  <div data-analytics-prompt hidden><button data-analytics-accept>Allow</button><button data-analytics-reject>Reject</button></div>
  <button data-analytics-preferences hidden>Settings</button></section><script src="/ream-analytics.js" defer></script>`
const server = createServer((req, res) => {
  res.setHeader('Content-Type', req.url === '/ream-analytics.js' ? 'text/javascript' : 'text/html')
  res.end(req.url === '/ream-analytics.js' ? script : html)
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  const collected = []
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js') return route.continue()
    if (url.pathname === '/g/collect') collected.push({ url, body: request.postData() })
    return route.abort()
  })
  const tab = await context.newPage()
  await tab.goto(`http://127.0.0.1:${server.address().port}/?token=private-test-value#private`)
  await tab.getByRole('button', { name: 'Allow' }).click()
  await delay(10000)
  const analyticsRequests = collected.filter(({ url }) => url.hostname.endsWith('google-analytics.com'))
  assert.equal(analyticsRequests.length, 1, `Expected one Analytics collection request, received ${analyticsRequests.length}.`)
  for (const { url, body } of collected) {
    assert.equal(url.searchParams.get('en'), 'page_view')
    assert.equal(url.searchParams.get('dl'), pageLocation)
    assert.equal(url.searchParams.get('dr'), '')
    assert(!url.href.includes('private-test-value') && !body?.includes('private-test-value'))
  }
  await context.close()
  console.log('Verified one sanitized page view using the real Google tag; collection requests were blocked.')
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}
