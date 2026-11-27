import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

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
  const inline = await tab.locator('.hkr-article-detail__body img').all()
  assert(inline.length > 0, 'The selected article has inline media.')
  for (const image of inline) await decodeImage(image)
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
    await verifyPdf(tab, origin)
    const missing = await tab.request.get(origin.site + hkrAsset + 'ream-verifier-missing.webp')
    assert.equal(missing.status(), 404)
  } finally {
    await context.close()
  }
}
