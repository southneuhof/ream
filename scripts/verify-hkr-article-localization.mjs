import assert from 'node:assert/strict'
import { editorFrame, editorFrameSelector, localizeInEditor } from './localize-in-editor.mjs'

const sourceLocale = 'en'
const targetLocale = 'en-US'

function nativeRoute(origin, { type, id, locale, mode = 'draft', action }) {
  const path = `/api/v1/${type}/${encodeURIComponent(id)}${action ? '/' + action : ''}`
  const url = new URL(path, origin.cms)
  url.searchParams.set('aposLocale', locale)
  url.searchParams.set('aposMode', mode)
  return url.href
}

async function read(response) {
  assert.equal(response.status(), 200, `${response.url()} returned ${response.status()}: ${await response.text()}`)
  return response.json()
}

async function prepareCategory(origin, publisher, id) {
  const category = { type: 'hkr-article-category', id }
  const published = await publisher.get(nativeRoute(origin, { ...category, locale: targetLocale, mode: 'published' }))
  if (published.ok()) return
  assert.equal(published.status(), 404, await published.text())

  const draft = await publisher.get(nativeRoute(origin, { ...category, locale: targetLocale }))
  if (draft.status() === 404) {
    const localized = await read(await publisher.post(nativeRoute(origin, { ...category, locale: sourceLocale, action: 'localize' }), {
      data: { toLocale: targetLocale },
    }))
    assert.equal(localized.aposDocId, id)
  } else {
    await read(draft)
  }
  await read(await publisher.post(nativeRoute(origin, { ...category, locale: targetLocale, action: 'publish' }), { data: {} }))
}

async function openEditorAndReturn({ browser, adminUrl, publisher, title, publicUrl, locale, edit }) {
  const context = await browser.newContext({ storageState: await publisher.storageState() })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(12_000)
    await tab.goto(adminUrl + '/editorial/articles', { waitUntil: 'domcontentloaded' })
    await tab.getByPlaceholder('Search...').fill(title)
    await tab.waitForURL(url => [...url.searchParams].some(([key, value]) => key.endsWith('.search') && value === title))
    const open = tab.getByRole('link', { name: title, exact: true })
    await open.waitFor()
    const returnUrl = tab.url()
    await open.click()
    await tab.waitForURL(url => url.pathname.startsWith('/admin/editorial/articles/') &&
      (locale === sourceLocale ? !url.searchParams.has('aposLocale') : url.searchParams.get('aposLocale') === locale))
    const path = new URL(publicUrl).pathname
    const frame = await editorFrame(tab, path)
    assert.equal(await frame.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), title)
    const body = frame.locator('.hkr-article-detail__body')
    await body.evaluate(element => element.scrollIntoView({ block: 'center' }))
    await body.getByText(/Cluster Cemara hadir/).waitFor()
    const result = await edit?.(tab, frame)
    await frame.getByRole('button', { name: 'Back to Admin Panel', exact: true }).click()
    await tab.waitForURL(returnUrl)
    await tab.locator(editorFrameSelector).waitFor({ state: 'detached' })
    await open.waitFor()
    return result
  } finally {
    await context.close()
  }
}

export async function verifyArticleLocalization({ browser, origin, adminUrl, publisher, article }) {
  const sourceUrl = origin.site + article.path
  const title = 'Cemara residential launch in Sawangan'
  const slug = 'cemara-residential-launch-verification'
  const targetUrl = `${origin.site}/en/article/${slug}`
  const lookup = await read(await publisher.get(origin.cms + '/api/v1/carta/masters/articles', { params: { search: article.title } }))
  const source = lookup.data.find(record => record.slug === article.slug)
  assert(source?.published && source.categoryIds.length > 0, 'Expected the published source article and its related categories.')

  for (const id of source.categoryIds) await prepareCategory(origin, publisher, id)
  const piece = { type: 'hkr-article', id: source.id }
  const localized = await openEditorAndReturn({
    browser, adminUrl, publisher, title: article.title, publicUrl: sourceUrl, locale: sourceLocale,
    edit: (tab, frame) => localizeInEditor(tab, { frame, targetLocale: 'English', manager: piece.type }),
  })
  assert.equal(localized.aposDocId, source.id)
  assert.equal(localized.aposLocale, targetLocale + ':draft')
  await read(await publisher.patch(nativeRoute(origin, { ...piece, locale: targetLocale }), { data: { title, slug } }))
  await openEditorAndReturn({
    browser, adminUrl, publisher, title, publicUrl: targetUrl, locale: targetLocale,
    edit: async (tab, frame) => {
      await frame.locator('.editor-toolbar__locale').getByRole('button').click()
      await frame.getByRole('menuitemradio', { name: /Bahasa Indonesia/ }).click()
      await frame.waitForURL(url => url.pathname === article.path)
      await tab.waitForURL(url => !url.searchParams.has('aposLocale'))
      assert.equal(await frame.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), article.title)
    },
  })

  const tab = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  tab.setDefaultTimeout(12_000)
  try {
    const canonical = tab.locator('link[rel=canonical]')
    const alternate = lang => tab.locator(`link[rel=alternate][hreflang=${lang}]`)
    const switcher = lang => tab.locator(`.hkr-navbar .hkr-language[hreflang=${lang}]`)
    const query = '?cari=Cemara&halaman=2'

    assert.equal((await tab.goto(targetUrl, { waitUntil: 'domcontentloaded' })).status(), 404)
    assert.equal((await tab.goto(sourceUrl + query, { waitUntil: 'domcontentloaded' })).status(), 200)
    assert.equal(await canonical.getAttribute('href'), sourceUrl)
    assert.equal(await alternate('en').count(), 0)
    assert.equal(await switcher('en').count(), 0)

    await read(await publisher.post(nativeRoute(origin, { ...piece, locale: targetLocale, action: 'publish' }), { data: {} }))
    await tab.reload({ waitUntil: 'domcontentloaded' })
    assert.equal(await alternate('id').getAttribute('href'), sourceUrl)
    assert.equal(await alternate('en').getAttribute('href'), targetUrl)
    assert.equal(await switcher('en').getAttribute('href'), targetUrl + query)
    await switcher('en').click()
    await tab.waitForURL(targetUrl + query)
    await tab.getByRole('heading', { level: 1, name: title, exact: true }).waitFor()
    assert.equal(await tab.locator('html').getAttribute('lang'), 'en')
    assert.equal(await canonical.getAttribute('href'), targetUrl)
    assert.equal(await alternate('id').getAttribute('href'), sourceUrl)
    assert.equal(await alternate('en').getAttribute('href'), targetUrl)
    assert.equal(await switcher('id').getAttribute('href'), sourceUrl + query)
    await switcher('id').click()
    await tab.waitForURL(sourceUrl + query)
    await tab.getByRole('heading', { level: 1, name: article.title, exact: true }).waitFor()

    const index = origin.site + '/article'
    const sourceSearch = '?cari=' + encodeURIComponent(article.title)
    const cards = tab.locator('.hkr-article-card')
    assert.equal((await tab.goto(index + sourceSearch, { waitUntil: 'domcontentloaded' })).status(), 200)
    assert.equal(await cards.getByRole('heading', { name: article.title, exact: true }).count(), 1)
    assert.equal((await tab.goto(origin.site + '/en/article' + sourceSearch, { waitUntil: 'domcontentloaded' })).status(), 200)
    assert.equal(await cards.count(), 0)
    await tab.getByRole('searchbox', { name: 'Search articles', exact: true }).fill(title)
    await tab.getByRole('searchbox', { name: 'Search articles', exact: true }).press('Enter')
    await tab.waitForURL(url => url.searchParams.get('cari') === title)
    const translated = cards.filter({ has: tab.getByRole('heading', { name: title, exact: true }) })
    assert.equal(await translated.getByRole('link').evaluate(link => link.href), targetUrl)
    console.log('HKR article localization, article language links, and locale-filtered article listings verified.')
  } finally {
    await tab.close()
  }
}
