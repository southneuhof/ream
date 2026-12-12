import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { verifyArticleLocalization } from './verify-hkr-article-localization.mjs'
import { verifyLocalizedMasters } from './verify-hkr-masters.mjs'
import { editorFrame, editorFrameSelector, openEditorInAdmin } from './localize-in-editor.mjs'

const snapshotUrl = new URL('../apps/apostrophe/hkr/content.json', import.meta.url)
const story = 'Article text saved and published by the HKR browser verification.'

function screenshotName(path) {
  return path.split('/').filter(Boolean).at(-1)
}

async function closePromotion(tab) {
  await tab.locator('dialog[data-section-popup][open]').evaluateAll(dialogs => dialogs.forEach(dialog => dialog.close()))
}

async function verifyPublicPages(browser, origin, output, snapshot) {
  const pages = Object.entries(snapshot.pages)
  const routes = [...pages, [snapshot.article.path, null]]
  const dimensions = [
    { name: 'desktop', viewport: { width: 1440, height: 960 } },
    { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  ]
  for (const { name, ...options } of dimensions) {
    const context = await browser.newContext({ ...options, reducedMotion: 'reduce' })
    try {
      const tab = await context.newPage()
      tab.setDefaultTimeout(12_000)
      for (const [path, entry] of routes) {
        const page = await tab.goto(origin.site + path, { waitUntil: 'domcontentloaded' })
        assert.equal(page.status(), 200, path)
        const shell = tab.locator('.hkr-site')
        await shell.waitFor()
        assert.equal(await shell.count(), 1, path)
        assert.equal(await tab.getByRole('navigation', { name: name === 'desktop' ? 'Navigasi utama' : 'Navigasi seluler' }).count() > 0 ||
          await tab.locator(name === 'desktop' ? '.hkr-navbar' : '.hkr-mobile-row').isVisible(), true, path)
        await tab.evaluate(() => document.fonts.ready)
        const sections = await shell.locator('main [data-section]').evaluateAll(blocks =>
          blocks.map(block => block.getAttribute('data-section')))
        const expected = entry?.sections.map(section => section.type) ?? []
        assert.deepEqual(sections, expected, path)
        const bodyWidth = await tab.evaluate(() => document.documentElement.scrollWidth)
        assert(bodyWidth <= options.viewport.width + 1, `${path} overflows the ${name} viewport: ${bodyWidth}px`)
        if (entry === null) {
          await shell.getByRole('heading', { level: 1, name: snapshot.article.title }).waitFor()
          assert.match(await shell.locator('article header').innerText(), /Promosi, H City Sawangan, Properti/)
          assert.equal(await tab.locator('link[rel="canonical"]').getAttribute('href'), origin.site + path)
        }
        const screenshot = `${name}-${screenshotName(path)}`
        if (await tab.locator('dialog[data-section-popup][open]').count()) {
          await tab.screenshot({ path: join(output, screenshot + '-popup.png'), animations: 'disabled' })
        }
        await closePromotion(tab)
        if (name === 'desktop') {
          await tab.evaluate(async () => {
            const images = [...document.querySelectorAll('.hkr-site img[loading="lazy"]')]
            for (const image of images) if (image.getClientRects().length) image.loading = 'eager'
            await Promise.race([
              Promise.allSettled(images.filter(image => image.loading === 'eager').map(image => image.decode())),
              new Promise(resolve => setTimeout(resolve, 2500)),
            ])
          })
        }
        await tab.screenshot({
          path: join(output, screenshot + '.png'), animations: 'disabled', fullPage: name === 'desktop',
        })
      }
    } finally {
      await context.close()
    }
  }
}

async function verifyNavigation(browser, origin) {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  try {
    const history = '/tentang-kami/sejarah-perusahaan'
    for (const tab of [desktop, mobile]) {
      tab.setDefaultTimeout(12_000)
      await tab.goto(origin.site + '/beranda', { waitUntil: 'domcontentloaded' })
      await closePromotion(tab)
    }
    await desktop.locator('.hkr-navbar').getByRole('button', { name: 'Tentang Kami' }).hover()
    await desktop.locator('.hkr-mega').getByRole('link', { name: 'Sejarah Perusahaan' }).click()
    await desktop.waitForURL(origin.site + history, { waitUntil: 'domcontentloaded' })
    const carousel = desktop.locator('[data-carousel-layout="timeline"]')
    const dot = carousel.getByRole('button', { name: 'Slide 2', exact: true })
    await dot.click()
    assert.equal(await dot.getAttribute('aria-pressed'), 'true')
    await mobile.getByRole('button', { name: 'Menu' }).click()
    const navigation = mobile.getByRole('navigation', { name: 'Navigasi seluler' })
    await navigation.getByRole('button', { name: 'Tentang Kami' }).click()
    await navigation.getByRole('link', { name: 'Sejarah Perusahaan' }).click()
    await mobile.waitForURL(origin.site + history, { waitUntil: 'domcontentloaded' })

    const nav = desktop.getByRole('navigation', { name: 'Navigasi utama', exact: true })
    for (const [path, hasTranslation] of [['/beranda', true], ['/hubungan-investor/laporan-tahunan', false]]) {
      await desktop.goto(origin.site + path, { waitUntil: 'domcontentloaded' })
      await desktop.evaluate(() => document.fonts.ready)
      assert.equal(await nav.locator(':scope > div > .hkr-nav-trigger').count(), 6)
      assert.equal(await nav.locator('.hkr-language').count(), Number(hasTranslation))
      const offset = await nav.evaluate(element => {
        const middle = target => {
          const { x, width } = target.getBoundingClientRect()
          return x + width / 2
        }
        return Math.abs(middle(element) - middle(element.querySelector(':scope > div')))
      })
      assert(offset <= 2, `${path} moved the menu ${offset}px away from the center`)
    }
  } finally {
    await Promise.all([desktop.close(), mobile.close()])
  }
}

async function verifyLocalizedDestinations(browser, origin, publisher) {
  const path = '/bisnis-kami/perumahan/h-city-sawangan'
  const renamed = path + '-verification'
  const api = origin.cms + '/api/v1'
  const config = await publisher.get(api + '/carta/locales')
  assert.equal(config.status(), 200)
  const english = (await config.json()).locales.find(locale => locale.prefix === '/en')
  assert(english, 'Expected the English HKR locale')

  const response = await publisher.get(api + '/carta/pages/tree', { params: { aposLocale: english.name, search: english.prefix + path } })
  assert.equal(response.status(), 200)
  const page = (await response.json()).data.find(record => record.slug === path)
  assert(page, 'Expected the English H City Sawangan destination')
  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  try {
    const list = origin.site + '/en/bisnis-kami'
    const menu = tab.locator('.hkr-mega a').filter({ hasText: /^H City Sawangan$/ })
    const project = tab.locator('[data-section="project-list"] a').filter({ hasText: /H City Sawangan/ })
    const fallback = tab.locator('.hkr-mega a').filter({ hasText: /^Annual Report$/ })
    assert.equal((await tab.goto(list, { waitUntil: 'domcontentloaded' })).status(), 200)
    assert.equal(await menu.getAttribute('href'), '/en' + path)
    assert.equal(await project.getAttribute('href'), '/en' + path)
    assert.equal(await fallback.getAttribute('href'), '/hubungan-investor/laporan-tahunan')

    const settings = await publisher.put(api + '/carta/pages/' + page.id, {
      params: { aposLocale: english.name },
      data: { title: page.title, slug: renamed, seoDescription: page.seoDescription },
    })
    assert.equal(settings.status(), 200, await settings.text())
    await tab.reload({ waitUntil: 'domcontentloaded' })
    assert.equal(await menu.getAttribute('href'), '/en' + path)
    assert.equal(await project.getAttribute('href'), '/en' + path)

    const publication = await publisher.post(api + '/@apostrophecms/page/' + page.id + '/publish', {
      params: { aposMode: 'draft', aposLocale: english.name }, data: {},
    })
    assert.equal(publication.status(), 200, await publication.text())
    await tab.reload({ waitUntil: 'domcontentloaded' })
    assert.equal(await menu.getAttribute('href'), '/en' + renamed)
    assert.equal(await project.getAttribute('href'), '/en' + renamed)
    assert.equal(await fallback.getAttribute('href'), '/hubungan-investor/laporan-tahunan')
    await closePromotion(tab)
    await project.click()
    await tab.waitForURL(origin.site + '/en' + renamed, { waitUntil: 'domcontentloaded' })
    assert.equal(await tab.locator('.hkr-navbar .hkr-language[hreflang=id]').getAttribute('href'), origin.site + path)
  } finally {
    await tab.close()
  }
}

async function verifyProjects(tab, origin) {
  const business = await tab.goto(origin.site + '/bisnis-kami', { waitUntil: 'domcontentloaded' })
  assert.equal(business.status(), 200)
  const list = tab.locator('[data-section="project-list"]')
  assert.equal(await list.locator('[data-filter-card]').count(), 21)
  await list.getByRole('button', { name: 'Gedung Kantor', exact: true }).click()
  assert.equal(await list.locator('[data-filter-empty]').isVisible(), true)
  await list.getByRole('button', { name: 'Perumahan', exact: true }).click()
  const residential = await list.locator('[data-filter-card]:visible').count()
  assert(residential > 0 && residential < 21)
  await list.getByRole('searchbox', { name: 'Cari proyek' }).fill('H City Sawangan')
  const card = list.locator('[data-filter-card]:visible')
  assert.equal(await card.count(), 1)
  assert.match(await card.innerText(), /H City Sawangan/)
  await card.click()
  await tab.waitForURL(origin.site + '/bisnis-kami/perumahan/h-city-sawangan', { waitUntil: 'domcontentloaded' })
  await closePromotion(tab)
  const showcase = tab.locator('[data-section="product-showcase"]')
  const sidebarWidth = await showcase.locator('.section-property-sidebar').evaluate(sidebar => sidebar.offsetWidth)
  const overviewWidth = await showcase.locator('[role="tabpanel"]:visible').first().evaluate(panel => panel.offsetWidth)
  assert(overviewWidth > sidebarWidth * 2, 'The desktop detail panel should occupy three columns')
  const clusterList = showcase.getByRole('tablist', { name: 'Cluster perumahan' })
  const clusters = clusterList.getByRole('tab')
  assert((await clusters.count()) > 1)
  const index = await clusters.evaluateAll(tabs => tabs.findIndex((button, position) => position > 0 &&
    document.getElementById(button.getAttribute('aria-controls'))?.querySelectorAll('[role="tab"]').length > 1))
  assert(index >= 1, 'A secondary cluster should contain multiple unit tabs')
  await clusters.nth(index).click()
  const cluster = showcase.locator('[role="tabpanel"]').filter({ visible: true }).first()
  const units = cluster.getByRole('tablist').getByRole('tab')
  await units.nth(1).click()
  assert.equal(await units.nth(1).getAttribute('aria-selected'), 'true')
  const panelId = await units.nth(1).getAttribute('aria-controls')
  assert.equal(await tab.locator('#' + panelId).isVisible(), true)
  await clusterList.getByRole('tab', { name: 'Cluster Damar' }).click()
  await showcase.getByRole('tab', { name: 'Virtual Tour' }).click()
  assert.equal(await showcase.locator('iframe:visible').getAttribute('src'), 'https://hkrdamar.viruma.id/id/interactive')

  const map = tab.locator('[data-section="location-map"]')
  assert.deepEqual(await map.getByRole('heading', { level: 3 }).allTextContents(), ['3 Menit', '5 Menit', '10 Menit'])
  await map.getByTitle('Peta lokasi').waitFor()

  const calculator = tab.locator('[data-section-calculator]')
  for (const key of ['price', 'deposit', 'term']) {
    await calculator.locator(`select[name="${key}"]`).selectOption({ index: 1 })
  }
  const installment = await calculator.locator('[data-calc="installment"]').innerText()
  const amount = Number(installment.replace(/\D/g, ''))
  assert(amount > 0, 'The mortgage calculator should show a positive monthly installment')
}

async function verifyAnnualReports(tab, origin) {
  const path = '/hubungan-investor/laporan-tahunan'
  const response = await tab.goto(origin.site + path, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  const reports = tab.locator('[data-section="data-list"]')
  const cards = reports.locator('[data-filter-card]')
  assert.equal(await cards.count(), 5)
  for (const href of await cards.getByRole('link', { name: 'Unduh Dokumen' }).evaluateAll(links => links.map(link => link.href))) {
    const request = new URL(href)
    assert.equal(request.origin + request.pathname, origin.site + '/kontak/permohonan-dokumen')
    assert(request.searchParams.get('nama_dokumen'), 'The access request names the annual report')
  }
  assert.equal(await cards.getByRole('link', { name: 'Unduh Dokumen' }).count(), 5)
  await cards.first().getByRole('button', { name: /^Pratinjau/ }).click()
  const preview = tab.locator('dialog.section-image-preview[open]')
  await preview.waitFor()
  await preview.getByRole('button', { name: 'Tutup' }).click()
  await preview.waitFor({ state: 'detached' })
}

async function verifyContact(tab, origin, backend) {
  const path = '/kontak/kontak-kami'
  const response = await tab.goto(origin.site + path, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  const form = tab.locator('[data-section-inquiry]')
  const values = {
    name: 'HKR Verification',
    email: 'hkr-verification@example.test',
    phone: '081234567890',
    subject: 'Local browser test',
    message: 'Verification of the contact form on the disposable CMS instance.',
  }
  const fill = async () => {
    for (const [key, value] of Object.entries(values)) await form.locator(`[name="${key}"]`).fill(value)
  }
  const submit = async (status, state) => {
    const [submission] = await Promise.all([
      tab.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/hkr/inquiries')),
      form.getByRole('button', { name: 'Kirim', exact: true }).click(),
    ])
    assert.equal(submission.status(), status)
    await form.locator(`[data-inquiry-status][data-state="${state}"]:visible`).waitFor()
    return submission
  }
  await fill()
  await form.locator('[name="phone"]').fill('invalid phone')
  await submit(400, 'error')
  await form.locator('[name="phone"]').fill(values.phone)
  await form.locator('[name="website"]').evaluate(input => { input.value = 'spam trap' })
  await submit(200, 'success')
  await fill()
  const saved = await submit(201, 'success')
  const receipt = await saved.json()
  assert.equal(receipt.received, true)
  assert.equal(receipt.submission.form, 'contact')
  assert.equal(receipt.submission.projectId, undefined)
  assert.equal(await form.locator('[name="message"]').inputValue(), '')
  const db = new DatabaseSync(join(backend, 'data', 'carta.sqlite'), { readOnly: true })
  try {
    const stored = db.prepare("SELECT _id, data FROM hkrInquiries WHERE json_extract(data, '$.email') = ?").all(values.email)
    assert.equal(stored.length, 1)
    const inquiry = JSON.parse(stored[0].data)
    assert.equal(stored[0]._id, receipt.submission.id)
    assert.equal(inquiry.message, values.message)
    assert.deepEqual(inquiry.page, { id: await form.getAttribute('data-page-id'), locale: 'en', path })
  } finally {
    db.close()
  }
}

async function verifyProjectInquiry(tab, origin, backend) {
  const path = '/bisnis-kami/perumahan/h-city-sawangan'
  await tab.goto(origin.site + '/media/promosi', { waitUntil: 'domcontentloaded' })
  const response = await tab.goto(origin.site + path, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200)
  await closePromotion(tab)
  const form = tab.locator('[data-section-inquiry]')
  const values = {
    name: 'HKR Project Verification', email: 'hkr-project@example.test', phone: '081234567890',
    message: 'Verify the H City Sawangan inquiry on the isolated local instance.',
  }
  for (const [key, value] of Object.entries(values)) await form.locator(`[name="${key}"]`).fill(value)
  const [submission] = await Promise.all([
    tab.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/v1/hkr/inquiries')),
    form.getByRole('button', { name: 'Kirim', exact: true }).click(),
  ])
  assert.equal(submission.status(), 201, await submission.text())
  await form.locator('[data-inquiry-status][data-state="success"]:visible').waitFor()
  const receipt = await submission.json()
  const db = new DatabaseSync(join(backend, 'data', 'carta.sqlite'), { readOnly: true })
  try {
    const stored = db.prepare("SELECT _id, data FROM hkrInquiries WHERE json_extract(data, '$.email') = ?").get(values.email)
    const inquiry = JSON.parse(stored.data)
    const project = JSON.parse(db.prepare(`SELECT data FROM aposDocs
      WHERE json_extract(data, '$.type') = 'hkr-project' AND json_extract(data, '$.aposLocale') = 'en:published'
      AND json_extract(data, '$.sourcePath') = ?`).get(path).data)
    assert.deepEqual(receipt.submission, { id: stored._id, form: 'project-inquiry', projectId: project.aposDocId })
    assert.equal(inquiry.projectId, project.aposDocId)
    assert.deepEqual(inquiry.page, { id: await form.getAttribute('data-page-id'), locale: 'en', path })
    assert.equal(inquiry.attributionVersion, 1)
    assert.equal(Object.hasOwn(inquiry, 'sourcePath'), false)
    const otherPage = db.prepare(`SELECT json_extract(data, '$.aposDocId') AS id FROM aposDocs
      WHERE json_extract(data, '$.slug') = '/kontak/kontak-kami' AND json_extract(data, '$.aposLocale') = 'en:published'`).get()
    for (const [email, page] of [
      ['hkr-mismatched-form@example.test', { id: otherPage.id, locale: 'en' }],
      ['hkr-legacy-inquiry@example.test', undefined],
    ]) {
      const result = await tab.evaluate(async data => {
        const response = await fetch('/api/v1/hkr/inquiries', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
        })
        return { status: response.status, body: await response.json() }
      }, { ...values, form: 'project-inquiry', sourcePath: path, email, page })
      assert.equal(result.status, 201)
      const stored = db.prepare('SELECT data FROM hkrInquiries WHERE _id = ?').get(result.body.submission.id)
      assert.deepEqual(result.body.submission, { id: result.body.submission.id, form: 'project-inquiry' })
      const resultRecord = JSON.parse(stored.data)
      assert.equal(resultRecord.attributionVersion, 1)
      for (const key of ['page', 'projectId', 'sourcePath']) assert.equal(Object.hasOwn(resultRecord, key), false, key)
    }
  } finally {
    db.close()
  }
}

async function verifyPromotions(tab, origin, article) {
  const listing = origin.site + '/media/promosi'
  assert.equal((await tab.goto(listing, { waitUntil: 'domcontentloaded' })).status(), 200)
  const tabs = tab.getByRole('navigation', { name: 'Kategori artikel' })
  const pagination = tab.getByRole('navigation', { name: 'Halaman artikel' })
  await pagination.getByRole('link', { name: /Berikutnya/ }).click()
  await tab.waitForURL(url => url.searchParams.get('halaman') === '2', { waitUntil: 'domcontentloaded' })
  assert.equal(await tab.locator('.hkr-article-card').count(), 1)
  await pagination.getByRole('link', { name: /Sebelumnya/ }).click()
  await tab.waitForURL(url => !url.searchParams.has('halaman'), { waitUntil: 'domcontentloaded' })
  for (const title of ['Properti', 'Hotel', 'Pengelolaan Gedung']) {
    const next = tabs.getByRole('link', { name: title, exact: true })
    const address = new URL(await next.getAttribute('href'), listing)
    await next.click()
    await tab.waitForURL(address.href, { waitUntil: 'domcontentloaded' })
    assert.equal(await next.getAttribute('aria-current'), 'page')
    assert((await tab.locator('.hkr-article-card').count()) > 0)
  }
  await tabs.getByRole('link', { name: 'Properti', exact: true }).click()
  const search = tab.getByRole('searchbox', { name: 'Cari artikel' })
  await search.fill('Promo Cluster Cemara')
  await search.press('Enter')
  await tab.waitForURL(url => url.searchParams.get('cari') === 'Promo Cluster Cemara', { waitUntil: 'domcontentloaded' })
  assert.equal(await tab.locator('.hkr-article-card').count(), 1)
  await tab.locator('.hkr-article-card').getByRole('link', { name: new RegExp(article.title) }).click()
  await tab.waitForURL(origin.site + article.path, { waitUntil: 'domcontentloaded' })
  await tab.getByRole('heading', { level: 1, name: article.title }).waitFor()
  assert.match(await tab.locator('.hkr-article-detail__body').innerText(), /Cluster Cemara hadir/)
}

async function verifyInlineSections(tab, adminUrl) {
  await tab.goto(adminUrl + '/editor?path=/beranda')
  const frame = await editorFrame(tab, '/beranda')
  const saved = () => tab.waitForResponse(response => response.ok() &&
    response.url().includes('/api/v1/@apostrophecms/page/') &&
    response.request().method() === 'PATCH' && response.request().postDataJSON()?._patches)

  const categories = frame.locator('[data-section="project-categories"]')
  await categories.scrollIntoViewIfNeeded()
  const title = categories.getByRole('textbox', { name: 'Title', exact: true }).first()
  const category = 'Inline category'
  await title.click()
  const titleSaved = saved()
  await title.fill(category)
  await title.blur()
  await titleSaved
  assert.equal(new URL(frame.url()).pathname, '/beranda')

  const content = frame.locator('[data-section="content-default"]')
  const products = content.nth(2)
  await products.scrollIntoViewIfNeeded()
  assert.equal(await products.getByRole('textbox', { name: 'Heading', exact: true }).inputValue(), 'Produk Kami')
  const richText = products.locator('.rtf-content')
  await richText.click()
  const description = 'Product introduction'
  const textSaved = saved()
  const input = richText.locator('[contenteditable=true]')
  await input.fill(description)
  await input.blur()
  await textSaved

  const image = content.first().getByRole('button', { name: 'Replace image', exact: true })
  const before = await image.locator('img').getAttribute('src')
  await image.click()
  const library = frame.getByRole('dialog', { name: 'Choose Images', exact: true })
  await library.locator('.apos-media-manager-display__media').first().click()
  const imageSaved = saved()
  await library.getByRole('button', { name: 'Select Image', exact: true }).click()
  await imageSaved
  assert.notEqual(await image.locator('img').getAttribute('src'), before)
  const undone = saved()
  await frame.getByRole('button', { name: 'Undo', exact: true }).click()
  await undone
  assert.equal(await image.locator('img').getAttribute('src'), before)
  await frame.getByRole('button', { name: 'Back to Admin Panel', exact: true }).click()
  await tab.locator(editorFrameSelector).waitFor({ state: 'detached' })

  const draft = await tab.request.get(new URL('/beranda?aposMode=draft', adminUrl).href)
  const html = await draft.text()
  assert(html.includes(category) && html.includes(description))
}

async function verifyPageEditor(browser, origin, adminUrl, output, publisher) {
  const context = await browser.newContext({ storageState: await publisher.storageState() })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(15_000)
    const path = '/tentang-kami/sejarah-perusahaan'
    const heading = 'Sejarah Perusahaan Updated'
    await tab.goto(adminUrl + '/pages')
    const row = tab.getByRole('row').filter({ has: tab.getByRole('cell', { name: path, exact: true }) })
    const frame = await openEditorInAdmin(tab, row.getByRole('link', { name: 'Open Editor' }), adminUrl, path)
    const field = frame.locator('[data-section="general-banner"]').getByRole('textbox', { name: 'Heading', exact: true })
    assert.equal(await field.inputValue(), 'Sejarah Perusahaan')
    const save = tab.waitForResponse(response => response.ok() &&
      response.url().includes('/api/v1/@apostrophecms/page/') &&
      response.request().method() === 'PATCH' && response.request().postDataJSON()?._patches)
    await field.click()
    await field.fill(heading)
    await field.blur()
    await save
    const publicUrl = origin.site + path
    assert(!(await (await fetch(publicUrl)).text()).includes(heading), 'Anonymous readers only see the published page')
    await tab.screenshot({ path: join(output, 'native-page-editor.png'), animations: 'disabled' })
    const publication = tab.waitForResponse(response => response.ok() &&
      response.url().includes('/api/v1/@apostrophecms/page/') && response.url().includes('/publish'))
    await frame.getByRole('button', { name: 'Update', exact: true }).click()
    await publication
    assert((await (await fetch(publicUrl)).text()).includes(heading), 'Apostrophe publication updates the public page')
    await tab.goBack()
    await tab.waitForURL(adminUrl + '/pages')
    await verifyInlineSections(tab, adminUrl)
  } finally {
    await context.close()
  }
}

async function switchArticleVersion(frame, version) {
  await frame.getByRole('button', { name: /^Publication status:/ }).click()
  await frame.getByRole('dialog', { name: 'Publication status' }).getByText(version, { exact: true }).click()
  const article = frame.locator(`.hkr-article-detail[data-article-mode="${version.toLowerCase()}"]`)
  await article.waitFor()
  const body = article.locator('.hkr-article-detail__body')
  const editable = body.locator('[data-apos-area-editable]')
  await editable.waitFor({ state: version === 'Draft' ? 'attached' : 'detached' })
  if (version === 'Draft') {
    await frame.waitForLoadState('load')
    await editable.evaluate(element => element.scrollIntoView({ block: 'center' }))
  }
  return body
}

async function articleLayout(article) {
  await article.locator('.hkr-article-detail__cover').evaluate(image => image.decode())
  return article.evaluate(async element => {
    await document.fonts.ready
    const top = element.querySelector('header').getBoundingClientRect().top
    const regions = ['header', '.hkr-article-detail__cover', '.hkr-article-detail__body p', 'nav']
    return regions.map(selector => {
      const { left, top: y, width, height } = element.querySelector(selector).getBoundingClientRect()
      return [left, y - top, width, height].map(Math.round)
    })
  })
}

async function verifyArticleEditor(browser, origin, adminUrl, output, publisher, article) {
  const context = await browser.newContext({ storageState: await publisher.storageState() })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(15_000)
    await tab.setViewportSize({ width: 1440, height: 940 })
    const publicUrl = origin.site + article.path
    const draftUrl = publicUrl + '?aposMode=draft'
    await tab.goto(adminUrl + '/pages', { waitUntil: 'domcontentloaded' })
    const sidebar = tab.getByRole('navigation', { name: 'Main navigation' })
    await sidebar.getByRole('button', { name: 'Editorial', exact: true }).waitFor()
    const editorial = sidebar.locator('#sidebar-group-editorial')
    await editorial.getByRole('link', { name: 'Article Categories', exact: true }).click()
    await tab.waitForURL(adminUrl + '/editorial/article-categories')
    await tab.getByRole('heading', { name: 'Article Categories', exact: true }).waitFor()
    assert.deepEqual(await editorial.getByRole('link').allTextContents(), ['Articles', 'Article Categories'])
    assert.deepEqual(await sidebar.locator('#sidebar-group-masters').getByRole('link').allTextContents(), ['Projects', 'Business Categories'])
    await tab.getByRole('main').getByText('Create', { exact: true }).click()
    await tab.waitForURL(adminUrl + '/editorial/article-categories/new')
    await tab.getByRole('heading', { name: 'Create article category' }).waitFor()
    assert.equal(await tab.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Categories', { exact: true }).count(), 0)
    await editorial.getByRole('link', { name: 'Articles', exact: true }).click()
    await tab.waitForURL(adminUrl + '/editorial/articles')
    await tab.getByRole('heading', { name: 'Articles', exact: true }).waitFor()
    await tab.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Editorial', { exact: true }).waitFor()
    const cards = tab.locator('main article')
    await cards.first().getByRole('link').waitFor()
    await cards.locator('img').evaluateAll(images => Promise.allSettled(images.map(image => image.decode())))
    const cover = await cards.locator('img').first().boundingBox()
    assert(cover && Math.abs(cover.width - cover.height) < 1, 'Grid covers are square')
    await tab.screenshot({ path: join(output, 'editorial-grid.png'), animations: 'disabled' })
    await tab.setViewportSize({ width: 390, height: 844 })
    await tab.mouse.move(0, 0)
    await tab.screenshot({ path: join(output, 'editorial-grid-mobile.png'), animations: 'disabled' })
    await tab.setViewportSize({ width: 1440, height: 940 })
    const imported = cards.getByRole('link', { name: /Rasa Merdeka di Setiap Gigitan/ })
    const gridUrl = tab.url()
    await imported.click()
    const importedPath = '/article/-rasa-merdeka-di-setiap-gigitan-'
    const importedFrame = await editorFrame(tab, importedPath)
    const importedBody = importedFrame.locator('.hkr-article-detail__body')
    await importedBody.evaluate(element => element.scrollIntoView({ block: 'center' }))
    const importedParagraphs = importedBody.locator('[data-apos-area-editable] p')
    await importedParagraphs.first().waitFor()
    const importedText = (await importedParagraphs.allTextContents()).join('').trim()
    assert(importedText.length > 100, 'The original article text was restored')
    const viewport = await importedFrame.evaluate(() => ({ width: innerWidth, height: innerHeight }))
    const publicArticle = await browser.newPage({ viewport })
    let publicLayout
    try {
      await publicArticle.goto(origin.site + importedPath)
      publicLayout = await articleLayout(publicArticle.locator('.hkr-article-detail'))
    } finally {
      await publicArticle.close()
    }
    const importedArticle = importedFrame.locator('.hkr-article-detail')
    assert.deepEqual(await articleLayout(importedArticle), publicLayout, 'Draft uses the public article layout')
    const liveBody = await switchArticleVersion(importedFrame, 'Published')
    assert.deepEqual(await articleLayout(importedArticle), publicLayout, 'Published preview uses the public article layout')
    assert.equal((await liveBody.locator('p').allTextContents()).join('').trim(), importedText)
    assert.equal(await importedFrame.getByRole('link', { name: 'Baca artikel', exact: true }).count(), 0)
    await importedFrame.getByRole('button', { name: 'Back to Admin Panel', exact: true }).click()
    await tab.waitForURL(gridUrl)
    const firstCardTitle = await cards.first().getByRole('link').innerText()
    await tab.getByRole('button', { name: 'Next page', exact: true }).click()
    await tab.waitForURL(url => [...url.searchParams].some(([key, value]) => key.endsWith('.page') && value === '2'))
    await cards.first().getByRole('link').waitFor()
    assert.notEqual(await cards.first().getByRole('link').innerText(), firstCardTitle)
    await tab.getByRole('button', { name: 'Previous page', exact: true }).click()
    await cards.first().getByRole('link', { name: firstCardTitle, exact: true }).waitFor()
    await tab.getByPlaceholder('Search...').fill(article.title)
    await tab.waitForURL(url => [...url.searchParams].some(([key, value]) => key.endsWith('.search') && value === article.title))
    const open = cards.getByRole('link', { name: article.title, exact: true })
    await open.waitFor()
    const card = cards.filter({ has: tab.getByRole('link', { name: article.title, exact: true }) })
    await card.locator('img').hover({ force: true })
    assert.equal(await card.getByRole('button', { name: 'Preview image' }).count(), 0)
    const layout = await open.evaluate(link => {
      const { paddingLeft } = getComputedStyle(link.closest('h2').parentElement)
      const { transitionProperty, transitionDuration } = getComputedStyle(link, '::after')
      return { paddingLeft, transitionProperty, transitionDuration }
    })
    assert(parseFloat(layout.paddingLeft) > 0, 'Card copy has horizontal padding')
    assert.equal(layout.transitionProperty, 'background-color')
    assert(parseFloat(layout.transitionDuration) > 0)
    await tab.keyboard.press('Tab')
    await open.focus()
    assert.equal(await open.evaluate(el => getComputedStyle(el, '::after').outlineStyle), 'solid')
    await tab.mouse.move(0, 0)
    const listUrl = tab.url()
    const imageBounds = await card.locator('img').boundingBox()
    assert(imageBounds)
    await tab.mouse.click(imageBounds.x + imageBounds.width / 2, imageBounds.y + imageBounds.height / 2)
    await tab.waitForURL(url => url.pathname.startsWith('/admin/editorial/articles/'))
    const frame = await editorFrame(tab, article.path)
    const editorBounds = await tab.locator(editorFrameSelector).boundingBox()
    assert(editorBounds && editorBounds.height > 400, 'The Editor fills the content pane')
    assert.deepEqual(await frame.evaluate(() =>
      window.apos.adminBar.items.flatMap(item => (item.items || [item]).map(entry => entry.action))),
    ['@apostrophecms/login-logout'])
    assert.equal(await frame.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), article.title)
    await frame.getByRole('button', { name: 'Edit categories', exact: true }).click()
    const picker = frame.getByRole('dialog', { name: 'Choose Article categories' })
    const cancel = picker.getByRole('button', { name: 'Cancel', exact: true })
    await cancel.waitFor()
    await tab.getByRole('button', { name: 'Open account menu' }).click()
    await tab.getByRole('menuitem', { name: 'Keluar', exact: true }).click()
    await tab.getByText('Finish or close the active edit before leaving the Editor.').waitFor()
    assert(await cancel.isVisible())
    await cancel.click()
    await cancel.waitFor({ state: 'hidden' })
    await frame.locator('.hkr-article-detail img').first().evaluate(image => image.decode())
    const areaContent = frame.locator('.hkr-article-detail__body')
    await areaContent.evaluate(area => area.scrollIntoView({ block: 'center' }))
    await areaContent.getByText(/Cluster Cemara hadir/).waitFor()
    const nativeArea = frame.locator('.hkr-article-detail__body [data-apos-area-editable]')
    await nativeArea.waitFor({ state: 'attached' })
    await nativeArea.evaluate(area => area.scrollIntoView({ block: 'center' }))
    const area = frame.locator('.hkr-article-detail__body [data-apos-area]')
    await area.getByText(/Cluster Cemara hadir/).first().click()
    const input = area.locator('[contenteditable="true"]').first()
    await input.waitFor()
    const saved = tab.waitForResponse(r => r.ok() && r.url().includes('/api/v1/hkr-article/') &&
      r.request().method() === 'PATCH' && r.request().postDataJSON()?._patches)
    await input.press('ControlOrMeta+End')
    await tab.keyboard.insertText(' ' + story)
    await saved
    const draft = await (await context.request.get(draftUrl)).text()
    assert(draft.includes(story), 'The saved draft contains the change')
    assert(!(await (await fetch(publicUrl)).text()).includes(story), 'The anonymous route excludes unpublished edits')
    for (let cycle = 0; cycle < 2; cycle++) {
      const publishedBody = await switchArticleVersion(frame, 'Published')
      await publishedBody.getByText(/Cluster Cemara hadir/).waitFor()
      assert(!(await publishedBody.innerText()).includes(story))
      assert.equal(await publishedBody.getByRole('button', { name: 'Add Content', exact: true }).count(), 0)
      if (cycle === 0) await tab.screenshot({ path: join(output, 'editorial-preview.png'), animations: 'disabled' })
      const draftBody = await switchArticleVersion(frame, 'Draft')
      await draftBody.getByText(story, { exact: false }).waitFor()
      const insertion = draftBody.locator('.apos-area-widget-controls--add--bottom').getByRole('button', { name: 'Add Content', exact: true }).last()
      await insertion.waitFor()
    }
    await tab.screenshot({ path: join(output, 'native-article-editor.png'), animations: 'disabled' })
    const publication = tab.waitForResponse(r => r.ok() && r.url().includes('/api/v1/hkr-article/') && r.url().includes('/publish'))
    await frame.getByRole('button', { name: 'Update', exact: true }).click()
    await publication
    await frame.getByRole('button', { name: 'Updated', exact: true }).waitFor()
    assert((await (await fetch(publicUrl)).text()).includes(story), 'Apostrophe publication updates the public article')
    await tab.goBack()
    await tab.waitForURL(listUrl)
    await tab.locator(editorFrameSelector).waitFor({ state: 'detached' })
    await open.waitFor()
  } finally {
    await context.close()
  }
}

async function verifyMasterCrud(browser, origin, adminUrl, publisher) {
  const context = await browser.newContext({ storageState: await publisher.storageState() })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(15_000)
    const list = adminUrl + '/masters/project-categories'
    const cms = origin.cms + '/api/v1/carta/masters'
    await tab.goto(adminUrl + '/pages')
    await tab.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Business Categories' }).click()
    await tab.waitForURL(list)
    await tab.getByRole('heading', { name: 'Business Categories', exact: true }).waitFor()
    await tab.getByRole('main').getByText('Create', { exact: true }).click()
    await tab.getByRole('heading', { name: 'Create business category' }).waitFor()
    assert.equal(await tab.getByRole('navigation', { name: 'Breadcrumb' }).getByText('Categories', { exact: true }).count(), 0)
    await tab.getByRole('textbox', { name: /^Title\b/ }).fill('Verification category')
    await tab.getByRole('textbox', { name: /^Code\b/ }).fill('verify-category')
    const saved = tab.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/masters/project-categories'))
    await tab.getByRole('button', { name: 'Save and publish', exact: true }).click()
    const created = await saved
    assert.equal(created.status(), 201, await created.text())
    const category = await created.json()
    await tab.waitForURL(list)
    const row = tab.getByRole('row').filter({ hasText: 'verify-category' })
    await row.getByRole('link', { name: 'Edit', exact: true }).click()
    await tab.getByRole('textbox', { name: /^Title\b/ }).fill('Updated verification category')
    const update = tab.waitForResponse(response => response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.endsWith('/masters/project-categories/' + category.id))
    await tab.getByRole('button', { name: 'Save and publish', exact: true }).click()
    const updated = await update
    assert.equal(updated.status(), 200, await updated.text())
    await tab.waitForURL(list)
    await row.getByText('Updated verification category', { exact: true }).waitFor()
    const project = await context.request.post(cms + '/projects', {
      data: { title: 'Verification project', categoryId: category.id, location: 'Depok' },
    })
    assert.equal(project.status(), 201, await project.text())
    assert.deepEqual((await project.json()).categoryTitles, ['Updated verification category'])
    await tab.goto(adminUrl + '/masters/projects')
    await tab.getByPlaceholder('Search...').fill('Verification project')
    await tab.getByText('Verification project', { exact: true }).waitFor()
    await tab.getByText('Updated verification category', { exact: true }).waitFor()
    await tab.goto(list)
    await row.getByRole('button', { name: 'Delete', exact: true }).click()
    const deletion = tab.waitForResponse(response => response.request().method() === 'DELETE' &&
      new URL(response.url()).pathname.endsWith('/masters/project-categories/' + category.id))
    await tab.getByRole('dialog', { name: 'Delete record?' }).getByRole('button', { name: 'Delete', exact: true }).click()
    const deleted = await deletion
    assert.equal(deleted.status(), 200, await deleted.text())
    await row.waitFor({ state: 'detached' })
    assert.equal((await context.request.get(cms + '/project-categories/' + category.id)).status(), 404)
    const articleCategory = await context.request.post(cms + '/article-categories', { data: { title: 'Verification article category' } })
    assert.equal(articleCategory.status(), 201, await articleCategory.text())
    const categoryId = (await articleCategory.json()).id
    const input = { title: 'Verification article', publishedOn: '2026-11-18', categoryIds: [categoryId] }
    await tab.goto(adminUrl + '/editorial/articles')
    await tab.getByRole('main').getByText('Create', { exact: true }).click()
    await tab.getByRole('heading', { name: 'Create article', exact: true }).waitFor()
    await tab.getByRole('textbox', { name: /^Title\b/ }).fill(input.title)
    await tab.getByRole('textbox', { name: /^Display date\b/ }).fill(input.publishedOn)
    await tab.getByRole('main').getByRole('combobox', { name: /Categories/ }).click()
    await tab.getByText('Verification article category', { exact: true }).click()
    await tab.keyboard.press('Escape')
    const draftResponse = tab.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/v1/carta/masters/articles')
    await tab.locator('main form button[type="submit"]').click()
    const draft = await draftResponse
    assert.equal(draft.status(), 201, await draft.text())
    const article = await draft.json()
    assert.equal(article.published, false)
    assert.deepEqual(article.categoryIds, [categoryId])
    await tab.waitForURL(adminUrl + '/editorial/articles/' + article.id)
    const frame = await editorFrame(tab, article.urlPath)
    assert.equal(await frame.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), input.title)
    const emptyBody = frame.locator('.hkr-article-detail__body')
    await emptyBody.getByRole('button', { name: 'Add Content', exact: true }).click()
    await emptyBody.getByRole('button', { name: 'Rich Text', exact: true }).click()
    const editor = emptyBody.locator('[contenteditable="true"]').first()
    const paragraph = 'First paragraph added through the article editor.'
    const contentSaved = tab.waitForEvent('response', {
      predicate: response => response.ok() && response.request().method() === 'PATCH' &&
        response.request().postData()?.includes(paragraph),
    })
    await editor.fill(paragraph)
    await contentSaved
    await frame.getByRole('button', { name: 'Back to Admin Panel', exact: true }).click()
    await tab.waitForURL(adminUrl + '/editorial/articles')
    const oldEditPath = `/masters/articles/${article.id}/edit?aposLocale=en#details`
    await tab.goto(adminUrl + oldEditPath)
    await tab.waitForURL(adminUrl + oldEditPath.replace('/masters/', '/editorial/').replace('/edit?', '?'))
    const legacyFrame = await editorFrame(tab, article.urlPath)
    assert.equal(await legacyFrame.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), input.title)
    assert.equal(new URL(tab.url()).searchParams.get('aposLocale'), 'en')
    assert.equal(new URL(tab.url()).hash, '#details')
    await legacyFrame.getByRole('button', { name: 'Back to Admin Panel', exact: true }).click()
    await tab.locator(editorFrameSelector).waitFor({ state: 'detached' })
    const articlePath = cms + '/articles/' + article.id
    const metadata = await context.request.put(articlePath, { data: { ...input, excerpt: 'Updated in Carta.' } })
    assert.equal(metadata.status(), 200, await metadata.text())
    assert.equal((await metadata.json()).excerpt, 'Updated in Carta.')
    const archived = await context.request.delete(articlePath)
    assert.equal(archived.status(), 200, await archived.text())
    assert.equal((await context.request.get(articlePath)).status(), 404)
  } finally {
    await context.close()
  }
}

export async function verifyHkr({ browser, origin, adminUrl, output, publisher, backend }) {
  const screenshotDirectory = join(output, 'hkr')
  await mkdir(screenshotDirectory, { recursive: true })
  const snapshot = JSON.parse(await readFile(snapshotUrl, 'utf8'))
  await verifyPublicPages(browser, origin, screenshotDirectory, snapshot)
  console.log('HKR desktop and mobile captures complete.')
  await verifyNavigation(browser, origin)
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(12_000)
    await verifyProjects(tab, origin)
    await verifyAnnualReports(tab, origin)
    await verifyContact(tab, origin, backend)
    await verifyProjectInquiry(tab, origin, backend)
    console.log('HKR navigation, business directory, project, annual reports, and contact verified.')
    await verifyPromotions(tab, origin, snapshot.article)
    console.log('HKR promotions and categories verified.')
  } finally {
    await context.close()
  }
  await verifyPageEditor(browser, origin, adminUrl, screenshotDirectory, publisher)
  await verifyMasterCrud(browser, origin, adminUrl, publisher)
  await verifyLocalizedMasters({ browser, origin, adminUrl, publisher })
  await verifyArticleEditor(browser, origin, adminUrl, screenshotDirectory, publisher, snapshot.article)
  await verifyArticleLocalization({ browser, origin, adminUrl, publisher, article: snapshot.article })
  await verifyLocalizedDestinations(browser, origin, publisher)
  console.log('Verified the eight HK Realtindo routes at desktop and mobile widths, project filters, nested tabs, mortgage calculator, annual report requests and preview, inquiry storage, article categories, and native page and article publication.')
}
