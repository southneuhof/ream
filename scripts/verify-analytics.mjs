import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { analyticsConfig } from '../apps/site/src/analytics/config.js'

const env = { CARTA_ANALYTICS_ORIGIN: 'https://ream.example', CARTA_GA4_MEASUREMENT_ID: 'G-TEST123' }
const page = { origin: env.CARTA_ANALYTICS_ORIGIN, pathname: '/beranda', search: new URLSearchParams('email=private@example.com'), published: true, authenticated: false, error: false }
assert.deepEqual(analyticsConfig(page, env), { measurementId: 'G-TEST123', pageLocation: 'https://ream.example/beranda' })
for (const change of [
  { origin: 'https://other.example' }, { published: false }, { authenticated: true }, { error: true },
  ...['aposMode', 'aposRefresh', 'aposEdit', 'aposShareId', 'aposShareKey', 'cartaFrame', 'cartaEdit'].map(key => ({ search: new URLSearchParams(`${key}=1`) })),
]) assert.equal(analyticsConfig({ ...page, ...change }, env), null)
for (const change of [
  { CARTA_ANALYTICS_ORIGIN: 'http://localhost:4321' }, { CARTA_ANALYTICS_ORIGIN: 'https://ream.example/' },
  { CARTA_GA4_MEASUREMENT_ID: 'invalid' }, { CARTA_GA4_MEASUREMENT_ID: '' },
]) assert.equal(analyticsConfig(page, { ...env, ...change }), null)

const script = await readFile(new URL('../apps/site/public/ream-analytics.js', import.meta.url), 'utf8')
const html = `<!doctype html><section data-ream-analytics data-measurement-id="G-TEST123" data-page-location="https://ream.example/beranda"
  data-submission-events='{"project-inquiry":"hkr_project_inquiry_submitted"}' data-contact-link-event="hkr_contact_link_clicked" hidden>
  <div data-analytics-prompt hidden><button data-analytics-accept>Allow analytics</button><button data-analytics-reject>Reject analytics</button></div>
  <button data-analytics-preferences hidden>Analytics preferences</button></section>
  <div class="hkr-site"><a href="mailto:private@example.test?subject=private-url-value">Email us</a></div>
  <script src="/ream-analytics.js" defer></script>`
const receipt = { id: 'saved-receipt', form: 'project-inquiry', projectId: 'sample-project', name: 'private-name' }
function dispatchSubmission(detail) {
  document.dispatchEvent(new CustomEvent('ream:hkr-submission', { detail }))
}
const server = createServer((req, res) => {
  res.setHeader('Content-Type', req.url === '/ream-analytics.js' ? 'text/javascript' : 'text/html')
  res.end(req.url === '/ream-analytics.js' ? script : html)
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext()
  const requests = []
  await context.route('https://www.googletagmanager.com/**', async route => {
    requests.push(route.request().url())
    await route.fulfill({ contentType: 'text/javascript', body: '' })
  })
  const tab = await context.newPage()
  await tab.goto(`http://127.0.0.1:${server.address().port}/?email=private@example.com#private`)
  await tab.getByRole('button', { name: 'Reject analytics' }).click()
  await tab.evaluate(dispatchSubmission, receipt)
  await tab.getByRole('link', { name: 'Email us' }).click()
  assert.equal(requests.length, 0)
  await tab.reload()
  assert.equal(await tab.getByRole('button', { name: 'Allow analytics' }).isVisible(), false)
  assert.equal(requests.length, 0)
  await tab.getByRole('button', { name: 'Analytics preferences' }).click()
  await Promise.all([
    tab.waitForRequest('https://www.googletagmanager.com/**'),
    tab.getByRole('button', { name: 'Allow analytics' }).click(),
  ])
  assert.equal(requests.length, 1)
  const events = await tab.evaluate(() => window.dataLayer.map(entry => Array.from(entry)))
  assert.equal(events.filter(entry => entry[0] === 'event' && entry[1] === 'page_view').length, 1)
  const view = events.find(entry => entry[0] === 'event' && entry[1] === 'page_view')
  assert.equal(view[2].page_location, 'https://ream.example/beranda')
  assert.equal(view[2].page_referrer, '')
  await tab.evaluate(dispatchSubmission, receipt)
  await tab.evaluate(dispatchSubmission, receipt)
  await tab.evaluate(dispatchSubmission, { id: 'untrusted-form', form: 'private-name' })
  await tab.getByRole('link', { name: 'Email us' }).click()
  assert.deepEqual(await tab.evaluate(() => window.dataLayer.slice(-2).map(entry => Array.from(entry))), [
    ['event', 'hkr_project_inquiry_submitted', { project_id: 'sample-project' }],
    ['event', 'hkr_contact_link_clicked', { contact_method: 'email' }],
  ])
  await Promise.all([
    tab.waitForRequest('https://www.googletagmanager.com/**'),
    tab.reload(),
  ])
  assert.equal(requests.length, 2)
  await tab.evaluate(dispatchSubmission, receipt)
  assert.equal(await tab.evaluate(() => window.dataLayer.some(entry => entry[1] === 'hkr_project_inquiry_submitted')), false)
  assert.equal(await tab.getByRole('button', { name: 'Allow analytics' }).isVisible(), false)
  await tab.getByRole('button', { name: 'Analytics preferences' }).click()
  await Promise.all([tab.waitForNavigation(), tab.getByRole('button', { name: 'Reject analytics' }).click()])
  await tab.reload()
  assert.equal(requests.length, 2)
  await context.close()
  console.log('Verified public page eligibility, consent, sanitized page views, submission deduplication, contact clicks, and withdrawal.')
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}
