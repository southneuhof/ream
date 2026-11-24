import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const measurementId = process.env.CARTA_GA4_MEASUREMENT_ID
assert(/^G-[A-Z0-9]+$/.test(measurementId || ''), 'Set CARTA_GA4_MEASUREMENT_ID to the stream ID.')
const script = await readFile(new URL('../apps/site/public/ream-analytics.js', import.meta.url), 'utf8')
const pageLocation = 'https://ream.example/beranda'
const html = `<!doctype html><title>Public test</title><section data-ream-analytics data-measurement-id="${measurementId}" data-page-location="${pageLocation}"
  data-submission-events='{"project-inquiry":"hkr_project_inquiry_submitted"}' data-contact-link-event="hkr_contact_link_clicked" hidden>
  <div data-analytics-prompt hidden><button data-analytics-accept>Allow</button><button data-analytics-reject>Reject</button></div>
  <button data-analytics-preferences hidden>Settings</button></section>
  <div class="hkr-site">
    <form><input name="email" type="email" aria-label="Email"><button>Send</button></form>
    <a href="mailto:private@example.test?subject=private-url-value">Email us</a>
    <a href="https://wa.me/?text=private-share-value">Share on WhatsApp</a>
  </div>
  <script>document.querySelector('form').addEventListener('submit', event => event.preventDefault())</script>
  <script src="/ream-analytics.js" defer></script>`
const server = createServer((req, res) => {
  res.setHeader('Content-Type', req.url === '/ream-analytics.js' ? 'text/javascript' : 'text/html')
  res.end(req.url === '/ream-analytics.js' ? script : html)
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  const collected = []
  const referers = []
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    referers.push(request.headers().referer || '')
    if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js') return route.continue()
    if (url.pathname === '/g/collect') {
      collected.push({ url, body: request.postData() })
      return route.fulfill({ status: 204 })
    }
    return route.abort()
  })
  const tab = await context.newPage()
  await tab.goto(`http://127.0.0.1:${server.address().port}/?token=private-test-value#private`)
  await tab.getByRole('button', { name: 'Allow' }).click()
  await tab.getByRole('textbox', { name: 'Email' }).fill('private-form@example.test')
  await tab.getByRole('button', { name: 'Send' }).click()
  await tab.evaluate(() => {
    const detail = { id: 'private-receipt', form: 'project-inquiry', projectId: 'public-project', message: 'private-message' }
    document.dispatchEvent(new CustomEvent('ream:hkr-submission', { detail }))
    document.dispatchEvent(new CustomEvent('ream:hkr-submission', { detail }))
    // Control for a WhatsApp sharing link without leaving the page.
    const share = document.querySelector('a[href^="https://wa.me/"]')
    share.addEventListener('click', event => event.preventDefault())
    share.click()
  })
  await tab.getByRole('link', { name: 'Email us' }).click()
  await delay(10000)
  assert(referers.every(referer => !referer.includes('private')), 'A private URL reached a third-party request header.')
  const events = []
  for (const { url, body } of collected) {
    assert.equal(url.hostname.endsWith('google-analytics.com'), true, `${url.hostname}: ${url.searchParams.get('en')}`)
    assert(!url.href.includes('private') && !body?.includes('private'), 'Google received an unapproved URL or form value.')
    for (const line of (body || '').split('\n')) {
      const params = new URLSearchParams(url.search)
      for (const [key, value] of new URLSearchParams(line)) params.set(key, value)
      assert.equal(params.get('dl'), pageLocation)
      assert.equal(params.get('dr'), '')
      events.push({ event: params.get('en'), project: params.get('ep.project_id'), method: params.get('ep.contact_method') })
    }
  }
  assert.deepEqual(events, [
    { event: 'page_view', project: null, method: null },
    { event: 'hkr_project_inquiry_submitted', project: 'public-project', method: null },
    { event: 'hkr_contact_link_clicked', project: null, method: 'email' },
  ])
  await context.close()
  console.log('Intercepted one page view, one saved submission, and one contact click from the real Google tag. Only approved fields were present.')
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
}
