import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { editorFrame } from './localize-in-editor.mjs'

const hkrAsset = '/hkr/media/'
const articlePath = '/article/manajemen-walkthrough'
const presentationPath = '/hubungan-investor/presentasi-perusahaan'

async function visit(tab, url) {
  const response = await tab.goto(url, { waitUntil: 'domcontentloaded' })
  assert.equal(response?.status(), 200, url)
}

async function decodeImage(image) {
  assert((await image.getAttribute('src'))?.startsWith(hkrAsset))
  await image.evaluate(element => {
    element.loading = 'eager'
    return element.decode()
  })
}

async function decodePath(tab, path) {
  assert(path?.startsWith(hkrAsset))
  await tab.evaluate(async url => {
    const image = new Image()
    image.src = url
    await image.decode()
  }, path)
}

async function verifyRange(request, url, contentType) {
  const response = await request.get(url, { headers: { Range: 'bytes=0-31' } })
  assert.equal(response.status(), 206, url)
  assert.equal(response.headers()['content-type'], contentType)
  assert.match(response.headers()['content-range'], /^bytes 0-31\/\d+$/)
  const bytes = await response.body()
  assert.equal(bytes.length, 32)
  return bytes
}

async function verifyHome(tab, { site }, localePath) {
  await visit(tab, site + localePath + '/beranda')
  assert.equal(await tab.locator('html').getAttribute('lang'), localePath ? 'en' : 'id')
  const video = tab.locator(`main video[src^="${hkrAsset}"]`).first()
  const source = await video.getAttribute('src')
  await decodePath(tab, await video.getAttribute('poster'))
  await verifyRange(tab.request, site + source, 'video/mp4')
  await video.evaluate(async element => {
    const waitFor = type => new Promise((resolve, reject) => {
      const events = new AbortController()
      const finish = callback => {
        clearTimeout(timeout)
        events.abort()
        callback()
      }
      const timeout = setTimeout(() => finish(() => reject(new Error(`Timed out waiting for video ${type}`))), 12_000)
      element.addEventListener(type, () => finish(resolve), { signal: events.signal })
      element.addEventListener('error', () => finish(() => reject(element.error)), { signal: events.signal })
    })
    element.autoplay = false
    element.pause()
    if (!element.readyState) {
      const loaded = waitFor('loadedmetadata')
      element.preload = 'metadata'
      element.load()
      await loaded
    }
    const seeked = waitFor('seeked')
    const time = element.duration / 2
    element.currentTime = time
    await seeked
    if (!element.videoWidth || Math.abs(element.currentTime - time) > 0.5) {
      throw new Error('The HKR hero video did not decode and seek.')
    }
  })
  const category = tab.locator(`[data-hkr-section="project-categories"] a[style*="${hkrAsset}"]`).first()
  const background = (await category.getAttribute('style'))?.match(/url\("([^"]+)"\)/)?.[1]
  await decodePath(tab, background)
  await decodeImage(tab.locator(`[data-hkr-section="project-highlight-list"] img[src^="${hkrAsset}"]`).first())
  if (!localePath) await decodeImage(tab.locator(`[data-hkr-section="carousel"] img[src^="${hkrAsset}"]`).first())
}

async function verifyArticle(tab, { site }) {
  await visit(tab, site + '/beranda')
  const articleLink = tab.locator(`main a[href$="${articlePath}"]`).first()
  await decodeImage(articleLink.locator('img'))
  const linked = new URL(await articleLink.getAttribute('href'), site)
  assert.equal(linked.href, site + articlePath)
  await visit(tab, linked.href)
  await decodeImage(tab.locator('.hkr-article-detail__cover'))
  const images = tab.locator('.hkr-article-detail__body img[src]')
  assert.equal(await images.count(), 2, 'The article has both body images.')
  for (const image of await images.all()) {
    await image.evaluate(async element => {
      element.loading = 'eager'
      await element.decode()
    })
  }
}

async function articleImageLayout(article) {
  return article.evaluate(async element => {
    const regions = [...element.querySelectorAll('header, header h1, header time, .hkr-article-excerpt, .hkr-article-detail__cover, .hkr-article-detail__body p, .hkr-article-detail__body img[src], nav')]
    await Promise.all(regions.filter(region => region instanceof HTMLImageElement).map(image => {
      image.loading = 'eager'
      return image.decode()
    }))
    await document.fonts.ready
    const top = element.querySelector('header').getBoundingClientRect().top
    return regions.map(region => {
      const { left, top: y, width, height } = region.getBoundingClientRect()
      return [region.tagName, region.getAttribute('src'), ...[left, y - top, width, height].map(Math.round)]
    })
  })
}

async function switchArticleVersion(frame, version) {
  await frame.getByRole('button', { name: /^Publication status:/ }).click()
  await frame.getByRole('dialog', { name: 'Publication status' }).getByText(version, { exact: true }).click()
  await frame.locator(`[data-article-mode="${version.toLowerCase()}"]`).waitFor()
}

async function editArticleMetadata(tab, frame, article) {
  const title = article.getByRole('textbox', { name: 'Title', exact: true })
  const excerpt = article.getByRole('textbox', { name: 'Excerpt', exact: true })
  const categories = article.getByRole('button', { name: 'Edit categories', exact: true })
  const cover = article.locator('.hkr-article-detail__cover')
  const before = {
    title: await title.inputValue(),
    excerpt: await excerpt.inputValue(),
    categories: await categories.innerText(),
    cover: await cover.getAttribute('src'),
    date: await article.locator('header time').getAttribute('datetime'),
  }
  const titles = before.categories.split(', ')
  assert(titles.length > 1, 'The fixture starts with multiple categories.')
  const after = { title: before.title + ' revised', excerpt: 'Edited excerpt', categories: titles.slice(1).join(', '), date: '2026-08-12' }
  const saved = key => tab.waitForResponse(response => response.ok() && response.request().method() === 'PATCH' &&
    new URL(response.url()).pathname.startsWith('/api/v1/hkr-article/') &&
    response.request().postDataJSON()?._patches?.some(patch => Object.hasOwn(patch, key)))

  for (const [key, field] of [['title', title], ['excerpt', excerpt]]) {
    const change = saved(key)
    await field.fill(after[key])
    await field.blur()
    await change
  }
  await article.getByRole('button', { name: 'Edit display date', exact: true }).click()
  const dateInput = frame.getByLabel('Display date', { exact: true })
  assert.equal(await dateInput.inputValue(), before.date)
  await dateInput.fill(after.date)
  const dateChange = saved('publishedOn')
  await frame.getByRole('button', { name: 'Save date', exact: true }).click()
  await dateChange
  assert.equal(await article.locator('header time').innerText(), '12 Agustus 2026')

  await categories.click()
  const categoryPicker = frame.getByRole('dialog', { name: 'Choose Article categories', exact: true })
  const category = categoryPicker.getByRole('checkbox', { name: 'Toggle selection of ' + titles[0], exact: true })
  assert(await category.isChecked())
  await category.press('Space')
  assert.equal(await category.isChecked(), false)
  const categoryChange = saved('_categories')
  await categoryPicker.getByRole('button', { name: 'Select Article categories', exact: true }).click()
  await categoryChange
  assert.equal(await categories.innerText(), after.categories)

  await article.getByRole('button', { name: 'Edit cover image', exact: true }).click()
  const imagePicker = frame.getByRole('dialog', { name: 'Choose Images', exact: true })
  await imagePicker.getByRole('button', { name: 'Manajemen Walkthrough 1', exact: true }).click()
  const coverChange = saved('_coverImage')
  await imagePicker.getByRole('button', { name: 'Select Image', exact: true }).click()
  await coverChange
  after.cover = await cover.getAttribute('src')
  assert.match(after.cover, /\/uploads\/attachments\//)

  return { before, after }
}

async function verifyArticleImageEditor(browser, { site }, publisher) {
  const context = await browser.newContext({
    storageState: await publisher.storageState(),
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  })
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(15_000)
    await visit(tab, site + '/admin/editorial/articles')
    await tab.getByRole('link', { name: /Manajemen Walkthrough/ }).click()
    const frame = await editorFrame(tab, articlePath)
    const article = frame.locator('.hkr-article-detail')
    const body = article.locator('.hkr-article-detail__body')
    const images = body.locator('img[src]')
    const renderedDraft = async () => {
      await article.locator('header').scrollIntoViewIfNeeded()
      await article.getByRole('textbox', { name: 'Title', exact: true }).waitFor()
      await body.evaluate(element => element.scrollIntoView({ block: 'center' }))
      await body.locator('[data-apos-area-editable]').waitFor({ state: 'attached' })
      await body.locator('.ProseMirror').first().waitFor()
      await images.nth(1).waitFor()
      assert.equal(await images.count(), 2, 'Both imported images are visible in Draft.')
    }
    await renderedDraft()
    const draft = await articleImageLayout(article)
    await switchArticleVersion(frame, 'Published')
    assert.deepEqual(await articleImageLayout(article), draft, 'Draft and Published use the same article layout.')
    assert.equal(await body.getByRole('button', { name: 'Add Content', exact: true }).count(), 0)
    assert.equal(await article.getByRole('textbox').count(), 0)
    assert.equal(await article.getByRole('button', { name: /^Edit (categories|cover image|display date)$/ }).count(), 0)
    await switchArticleVersion(frame, 'Draft')
    await renderedDraft()

    const lastInsert = body.locator('.apos-area-widget-controls--add--bottom').last()
    await lastInsert.getByRole('button', { name: 'Add Content', exact: true }).click()
    await lastInsert.getByRole('dialog').getByRole('button', { name: 'Image', exact: true }).waitFor()
    await tab.keyboard.press('Escape')

    const firstImage = images.first()
    const replacement = await images.last().getAttribute('src')
    const original = await firstImage.getAttribute('src')
    assert.notEqual(replacement, original)
    await firstImage.click()
    const widget = body.locator('.apos-area-widget-wrapper').filter({ has: frame.locator('img[src]') }).first()
    await widget.getByRole('button', { name: 'Edit', exact: true }).click()
    const edit = frame.getByRole('dialog', { name: 'Edit Image', exact: true })
    await edit.getByRole('button', { name: /^Browse(?: Images)?$/ }).click()
    const library = frame.getByRole('dialog', { name: 'Choose Images', exact: true })
    await library.getByRole('button', { name: 'Manajemen Walkthrough 2', exact: true }).click()
    await library.getByRole('button', { name: 'Select Image', exact: true }).click()
    const save = tab.waitForResponse(response => response.ok() && response.request().method() === 'PATCH' &&
      new URL(response.url()).pathname.startsWith('/api/v1/hkr-article/'))
    await edit.getByRole('button', { name: 'Save Image', exact: true }).click()
    await save
    await switchArticleVersion(frame, 'Published')
    assert.equal(await firstImage.getAttribute('src'), original, 'Published keeps the previous image.')
    await switchArticleVersion(frame, 'Draft')
    await renderedDraft()
    assert.equal(await firstImage.getAttribute('src'), replacement, 'Draft retains the selected replacement.')
    const { before, after } = await editArticleMetadata(tab, frame, article)
    const cover = article.locator('.hkr-article-detail__cover')
    const date = article.locator('header time')
    await switchArticleVersion(frame, 'Published')
    assert.equal(await article.locator('h1').innerText(), before.title)
    assert.equal(await article.locator('.hkr-article-excerpt').innerText(), before.excerpt)
    assert((await article.locator('header p').first().innerText()).endsWith(before.categories))
    assert.equal(await cover.getAttribute('src'), before.cover)
    assert.equal(await date.getAttribute('datetime'), before.date)
    await switchArticleVersion(frame, 'Draft')
    await renderedDraft()
    assert.equal(await article.getByRole('textbox', { name: 'Title', exact: true }).inputValue(), after.title)
    assert.equal(await article.getByRole('textbox', { name: 'Excerpt', exact: true }).inputValue(), after.excerpt)
    assert.equal(await article.getByRole('button', { name: 'Edit categories', exact: true }).innerText(), after.categories)
    assert.equal(await cover.getAttribute('src'), after.cover)
    assert.equal(await date.getAttribute('datetime'), after.date)
    const publication = tab.waitForResponse(response => response.ok() && response.request().method() === 'POST' &&
      new URL(response.url()).pathname.endsWith('/publish'))
    await frame.getByRole('button', { name: 'Update', exact: true }).click()
    await publication
    await frame.getByRole('button', { name: 'Updated', exact: true }).waitFor()
    await switchArticleVersion(frame, 'Published')
    assert.equal(await firstImage.getAttribute('src'), replacement, 'Published shows the replacement after Update.')
    assert.equal(await article.locator('h1').innerText(), after.title)
    assert.equal(await article.locator('.hkr-article-excerpt').innerText(), after.excerpt)
    assert((await article.locator('header p').first().innerText()).endsWith(after.categories))
    assert.equal(await cover.getAttribute('src'), after.cover)
    assert.equal(await date.getAttribute('datetime'), after.date)
  } finally {
    await context.close()
  }
}

async function verifyArticleHistory(tab, { site, cms }, publisher) {
  const api = cms + '/api/v1'
  async function read(path, method = 'GET', data) {
    const response = await publisher.fetch(api + path, { method, data })
    assert(response.ok(), `${method} ${path} returned ${response.status()}: ${await response.text()}`)
    return response.json()
  }
  const collection = await read('/hkr-article?aposMode=draft')
  const article = collection.results.find(doc => doc.slug === 'manajemen-walkthrough')
  assert(article?.thumbnail?.startsWith(hkrAsset))
  const draft = '/hkr-article/' + encodeURIComponent(article.aposDocId)
  const history = '/@apostrophecms/document-versions'
  const versions = await read(history + '?docId=' + encodeURIComponent(article._id))
  const published = versions.results.find(version => version.mode === 'published')
  assert(published, 'The article has a published version.')
  const version = await read(history + '/' + encodeURIComponent(published._id))

  await read(draft + '?aposMode=draft', 'PATCH', { thumbnail: '' })
  await read(draft + '/publish?aposMode=draft', 'POST', {})
  await visit(tab, site + articlePath)
  assert.equal(await tab.locator('.hkr-article-detail__cover').count(), 0)
  await read(draft + '?aposMode=draft', 'PUT', { ...version.doc, _restoreVersion: published._id })
  await read(draft + '/publish?aposMode=draft', 'POST', {})
  await visit(tab, site + articlePath)
  await decodeImage(tab.locator('.hkr-article-detail__cover'))
  assert.equal(await tab.locator('.hkr-article-detail__cover').getAttribute('src'), article.thumbnail)
}

async function verifyPdf(tab, { site }) {
  await visit(tab, site + presentationPath)
  const downloadLink = tab.getByRole('link', { name: 'Download', exact: true }).first()
  const [download] = await Promise.all([tab.waitForEvent('download'), downloadLink.click()])
  const downloaded = await readFile(await download.path())
  assert.equal(downloaded.subarray(0, 5).toString(), '%PDF-')

  await tab.getByRole('link', { name: 'Preview', exact: true }).first().click()
  await tab.waitForURL(url => url.pathname === '/media-preview')
  const preview = tab.locator('main iframe')
  const pdf = await preview.getAttribute('src')
  assert(new URL(pdf).pathname.startsWith(hkrAsset))
  const prefix = await verifyRange(tab.request, pdf, 'application/pdf')
  assert.deepEqual(prefix, downloaded.subarray(0, prefix.length))
  const head = await tab.request.head(pdf)
  const etag = head.headers().etag
  assert.equal(head.status(), 200)
  assert(etag)
  const resume = { Range: 'bytes=0-31' }
  const current = await tab.request.get(pdf, { headers: { ...resume, 'If-Range': etag } })
  assert.equal(current.status(), 206)
  assert.deepEqual(await current.body(), prefix)
  const stale = await tab.request.get(pdf, { headers: { ...resume, 'If-Range': '"stale"' } })
  assert.equal(stale.status(), 200)
  assert.deepEqual(await stale.body(), downloaded)
  const english = await tab.locator('.hkr-desktop .hkr-language[hreflang="en"]').getAttribute('href')
  await visit(tab, new URL(english, site).href)
  assert.equal(new URL(tab.url()).pathname, '/en/media-preview')
  assert.equal(await preview.getAttribute('src'), pdf)
}

export async function verifyHkrMedia({ browser, origin, publisher }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })
  try {
    const tab = await context.newPage()
    await verifyHome(tab, origin, '')
    await verifyHome(tab, origin, '/en')
    await verifyArticle(tab, origin)
    await verifyArticleHistory(tab, origin, publisher)
    await verifyArticleImageEditor(browser, origin, publisher)
    await verifyPdf(tab, origin)
    const missing = await tab.request.get(origin.site + hkrAsset + 'ream-verifier-missing.webp')
    assert.equal(missing.status(), 404)
  } finally {
    await context.close()
  }
}
