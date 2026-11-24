import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const fixture = name => new URL('../apps/apostrophe/hkr/' + name, import.meta.url)
const referencePaths = [
  '/tentang-kami/visi-misi',
  '/tentang-kami/manajemen',
  '/bisnis-kami/apartemen/apartemen-the-enviro-cikarang',
  '/bisnis-kami/hotel/harper-hotel',
  '/gcg/sertifikasi-iso',
  '/hubungan-investor/laporan-keuangan',
  '/hubungan-investor/sorotan-keuangan',
  '/media/keberlanjutan',
  '/karir',
  '/kontak/permohonan-dokumen',
  '/kontak/pusat-bantuan',
  '/en/beranda',
  '/en/tentang-kami/visi-misi',
]
const viewports = { desktop: { width: 1440, height: 960 }, mobile: { width: 390, height: 844 } }

async function readPublishedRoute(origin, path) {
  async function read() {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(30_000), redirect: 'manual' })
    return { status: response.status, html: await response.text() }
  }
  try {
    const page = await read()
    if (page.status !== 503) return page
  } catch (error) {
    if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error
  }
  return read().catch(error => { throw new Error(`Could not read ${path}`, { cause: error }) })
}

async function verifyRoutes(origin) {
  const [proof, expansion] = await Promise.all(['content.json', 'website-pages.json'].map(async name =>
    JSON.parse(await readFile(fixture(name), 'utf8'))))
  const locales = { id: { ...proof.pages, ...expansion.id.pages }, en: expansion.en.pages }
  for (const [language, pages] of Object.entries(locales)) {
    const routes = Object.entries(pages)
    for (let offset = 0; offset < routes.length; offset += 3) {
      await Promise.all(routes.slice(offset, offset + 3).map(async ([slug, page]) => {
        const path = (language === 'en' ? '/en' : '') + slug
        const { status, html } = await readPublishedRoute(origin, path)
        assert.equal(status, 200, path)
        assert.match(html, new RegExp(`<html\\b[^>]*\\blang="${language}"`), path)
        const visible = page.sections.filter(section => section.type !== 'floating-contact-button' || section.data.profile?.length)
        assert.deepEqual([...html.matchAll(/\bdata-hkr-section="([a-z-]+)"/g)].map(match => match[1]), visible.map(section => section.type), path)
      }))
    }
    console.log(`Verified ${routes.length} published ${language} routes and their section order.`)
  }
  const home = await fetch(origin, { redirect: 'manual' })
  assert.equal(home.status, 302)
  assert.equal(home.headers.get('location'), '/beranda')
  assert.equal((await fetch(origin + '/hubungan-investor')).status, 404)
  assert.equal((await fetch(origin + '/en/article/unavailable')).status, 404)
}

async function capturePages(browser, origin, output) {
  for (const [device, viewport] of Object.entries(viewports)) {
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' })
    try {
      for (const path of referencePaths) {
        const tab = await context.newPage()
        try {
          const response = await tab.goto(origin + path, { waitUntil: 'domcontentloaded' })
          assert.equal(response?.status(), 200, path)
          await tab.locator('.hkr-site main [data-hkr-section]').first().waitFor({ state: 'attached' })
          await tab.evaluate(() => document.fonts.ready)
          if (device === 'mobile') {
            assert(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} overflows the mobile viewport`)
          }
          const prefix = path.startsWith('/en/') ? 'en-' : ''
          const name = `${device}-${prefix}${path.split('/').at(-1)}`
          await tab.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
          if (device === 'desktop') {
            await tab.locator('img[loading="lazy"]').evaluateAll(images => {
              for (const image of images) image.loading = 'eager'
            })
            await tab.screenshot({ path: join(output, name + '-full.png'), animations: 'disabled', fullPage: true })
          }
        } finally {
          await tab.close()
        }
      }
    } finally {
      await context.close()
    }
  }
}

async function checkDocumentForms(tab, origin, backend) {
  await tab.goto(origin + '/hubungan-investor/laporan-keuangan', { waitUntil: 'domcontentloaded' })
  const reports = tab.locator('[data-hkr-section="data-list"]')
  const year = reports.locator('details').first()
  await year.locator('summary').click()
  assert.equal(await year.getAttribute('open'), null)
  const search = reports.getByRole('searchbox')
  await search.fill('Laporan Keuangan TW I 2024')
  await reports.getByText('Laporan Keuangan TW I 2024', { exact: true }).waitFor()
  assert.equal(await reports.locator('[data-filter-card]:visible').count(), 1)
  const access = reports.getByRole('link', { name: 'Unduh Dokumen', exact: true })
  await access.click()
  await tab.waitForURL(url => url.pathname === '/kontak/permohonan-dokumen')
  const form = tab.locator('[data-hkr-inquiry]')
  const name = 'Laporan Keuangan TW I 2024'
  assert.equal(await form.locator('[name="nama_dokumen"]').inputValue(), name)
  const values = {
    name: 'HKR Document Verification', email: 'hkr-document@example.test', phone: '081234567890',
    institution: 'Verification team', purpose: 'Verify the public document request on the isolated local instance.',
  }
  for (const [key, value] of Object.entries(values)) await form.locator(`[name="${key}"]`).fill(value)
  const submission = tab.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/hkr/inquiries'))
  await form.getByRole('button', { name: 'Kirim', exact: true }).click()
  const response = await submission
  assert.equal(response.status(), 201, await response.text())
  const receipt = await response.json()
  assert.equal(receipt.received, true)
  assert.equal(receipt.submission.form, 'document-request')
  await form.locator('[data-inquiry-status][data-state="success"]').waitFor()
  const db = new DatabaseSync(join(backend, 'data', 'carta.sqlite'), { readOnly: true })
  try {
    const stored = db.prepare("SELECT _id, data FROM hkrInquiries WHERE json_extract(data, '$.email') = ?").get(values.email)
    const record = JSON.parse(stored.data)
    assert.equal(stored._id, receipt.submission.id)
    assert.equal(record.page.path, '/kontak/permohonan-dokumen')
    assert.equal(record.nama_dokumen, name)
    assert.equal(record.institution, values.institution)
  } finally {
    db.close()
  }
  await tab.goto(origin + '/hubungan-investor/presentasi-perusahaan', { waitUntil: 'domcontentloaded' })
  await tab.getByRole('link', { name: 'Preview', exact: true }).first().click()
  await tab.waitForURL(url => url.pathname === '/media-preview')
  const preview = tab.locator('main iframe')
  await preview.waitFor()
  const alternate = new URL(await tab.locator('.hkr-desktop .hkr-language[hreflang="en"]').getAttribute('href'), origin)
  assert.equal(alternate.pathname, '/en/media-preview')
  assert.deepEqual([...alternate.searchParams], [...new URL(tab.url()).searchParams])
  const file = await fetch(await preview.getAttribute('src'))
  assert.equal(file.status, 200)
  assert.match(file.headers.get('content-type'), /^application\/pdf/)
  await file.body.cancel()
  assert.equal((await tab.request.get(origin + '/media-preview?url=https://example.test/test.pdf')).status(), 400)
}

async function verifyInteractions(browser, origin, backend) {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(12_000)
    await tab.goto(origin + '/tentang-kami/manajemen', { waitUntil: 'domcontentloaded' })
    const directory = tab.locator('[data-hkr-section="management-directory"]')
    assert.equal(await directory.locator('[data-profile-preview]:visible').count(), 3)
    await directory.getByRole('button', { name: /Ekwan Hadyanto/ }).click()
    const director = directory.getByRole('dialog', { name: 'Ekwan Hadyanto' })
    await director.waitFor()
    assert.match(await director.locator('.hkr-management-biography').textContent(), /Magister Manajemen/)
    await tab.keyboard.press('Escape')
    await directory.getByRole('tab', { name: /Sekretaris Perusahaan/ }).click()
    assert.equal(await directory.locator('[data-profile-preview]:visible').count(), 2)
    await directory.getByRole('button', { name: /Agung Anugrahanto/ }).click()
    const profile = directory.getByRole('dialog', { name: 'Agung Anugrahanto' })
    await profile.waitFor()
    await tab.keyboard.press('Escape')
    await profile.waitFor({ state: 'hidden' })
    await tab.locator('.hkr-desktop .hkr-language').click()
    await tab.waitForURL(origin + '/en/tentang-kami/manajemen')
    await directory.getByRole('tab', { name: 'Board of Directors' }).waitFor()
    await tab.locator('.hkr-desktop .hkr-language').click()
    await tab.waitForURL(origin + '/tentang-kami/manajemen')
    await tab.goto(origin + '/hubungan-investor/sorotan-keuangan', { waitUntil: 'domcontentloaded' })
    await tab.waitForFunction(() => [...document.querySelectorAll('hkr-chart')].length === 3 &&
      [...document.querySelectorAll('hkr-chart')].every(node => !!node.chart))
    await tab.goto(origin + '/pelaporan-backup/whistleblowing-system', { waitUntil: 'domcontentloaded' })
    const reportingLinks = tab.locator('main a[href^="https://wbs.hkrealtindo.com/"]')
    assert.equal(await reportingLinks.count(), 2)
    await checkDocumentForms(tab, origin, backend)
  } finally {
    await context.close()
  }
}

export async function verifyHkrPages({ browser, origin, output, backend }) {
  const screenshots = join(output, 'hkr-pages')
  await mkdir(screenshots, { recursive: true })
  await verifyRoutes(origin.site)
  await verifyInteractions(browser, origin.site, backend)
  await capturePages(browser, origin.site, screenshots)
  console.log('Verified localized navigation, leadership dialogs, financial charts, disclosure search, safe PDF preview, document requests and reporting links. Captured 26 desktop and mobile views.')
}
