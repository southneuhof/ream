import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import * as compiler from 'vue/compiler-sfc'
import sharp from 'sharp'
import { GetObjectCommand, GetObjectTaggingCommand, HeadObjectCommand, PutObjectCommand } from './disposable-media.mjs'

const uploadPath = '/api/v1/@apostrophecms/attachment/upload'
const requireSite = createRequire(new URL('../apps/site/package.json', import.meta.url))
const png = {
  name: 'Media verification image.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWNQcinHihiGlgQAgcM3QWDdZTIAAAAASUVORK5CYII=', 'base64'),
}
const pdf = { name: 'Media verification file.pdf', mimeType: 'application/pdf', buffer: makePdf() }

function makePdf() {
  const content = 'BT /F1 12 Tf 10 100 Td (Media verification) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let body = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = body.length
    body += `${index + 1} 0 obj\n${object}\nendobj\n`
    return String(offset).padStart(10, '0') + ' 00000 n \n'
  })
  return Buffer.from(body + `xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${body.length}\n%%EOF\n`)
}

async function loomBundle() {
  compiler.registerTS(() => requireSite('typescript'))
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    plugins: [vue({ compiler })],
    resolve: {
      alias: { '@southneuhof/loom': fileURLToPath(new URL('../packages/loom/src', import.meta.url)) },
      dedupe: ['vue'],
    },
    build: {
      write: false,
      rolldownOptions: {
        input: fileURLToPath(new URL('./fixtures/loom-media.mjs', import.meta.url)),
        output: { codeSplitting: false },
      },
    },
  })
  const [bundle] = Array.isArray(result) ? result : [result]
  const entry = bundle.output.find(file => file.type === 'chunk' && file.isEntry)
  assert(entry, 'The Loom verification fixture must have a browser bundle.')
  return entry.code
}

async function verifyLoom({ browser, admin, viewer, origin }) {
  const bundle = await loomBundle()
  const url = new URL('/verify-loom-media/', origin.site).href
  const script = url + 'fixture.js'
  async function pageFor(account) {
    const context = await browser.newContext({ storageState: await account.storageState() })
    await context.route(url, route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body><div id="app"></div><script type="module" src="fixture.js"></script></body></html>',
    }))
    await context.route(script, route => route.fulfill({ contentType: 'text/javascript', body: bundle }))
    const tab = await context.newPage()
    const errors = []
    tab.on('pageerror', error => errors.push(error.message))
    await tab.goto(url)
    try {
      await tab.locator('#image input[type=file]').waitFor({ state: 'attached' })
    } catch (error) {
      await context.close()
      throw new Error('Loom media fixture did not mount. ' + errors.join(' '), { cause: error })
    }
    return tab
  }
  const tab = await pageFor(admin)
  try {
    async function setFile(field, file) {
      const [response] = await Promise.all([
        tab.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === uploadPath),
        tab.locator(`#${field} input[type=file]`).setInputFiles(file),
      ])
      assert.equal(response.status(), 200, await response.text())
      const uploaded = await response.json()
      const section = tab.locator('#' + field)
      const preview = field === 'image'
        ? section.getByRole('img', { name: file.name })
        : section.getByRole('link', { name: 'Download' })
      await preview.or(section.getByRole('alert')).first().waitFor()
      const model = JSON.parse(await section.locator('output').textContent())
      assert.equal(model?.id, uploaded._id, await section.innerText())
      assert.deepEqual({ name: model.name, mimeType: model.mimeType, size: model.size }, {
        name: file.name, mimeType: file.mimeType, size: file.buffer.length,
      })
      return { model, uploaded }
    }
    const image = await setFile('image', png)
    const file = await setFile('file', pdf)
    await tab.reload()
    const thumbnail = tab.getByRole('img', { name: png.name })
    await thumbnail.evaluate(element => element.decode())
    assert.equal(await thumbnail.getAttribute('src'), image.model.url)
    const download = tab.getByRole('link', { name: 'Download' })
    assert.equal(await download.getAttribute('href'), file.model.url)
    await tab.getByRole('button', { name: 'Preview', exact: true }).click()
    const preview = tab.locator('iframe')
    await preview.waitFor()
    assert.equal(await preview.getAttribute('src'), file.model.url)
    const read = await tab.request.get(new URL(file.model.url, origin.site).href)
    assert.deepEqual(await read.body(), pdf.buffer)

    const denied = await pageFor(viewer)
    try {
      const [response] = await Promise.all([
        denied.waitForResponse(result => result.request().method() === 'POST' && new URL(result.url()).pathname === uploadPath),
        denied.locator('#file input[type=file]').setInputFiles(pdf),
      ])
      assert.equal(response.status(), 403)
      await denied.getByRole('button', { name: 'Clear file selection' }).waitFor()
      assert.equal(await denied.locator('#file output').textContent(), 'null')
    } finally {
      await denied.context().close()
    }
    return { image: image.uploaded, file: file.uploaded }
  } finally {
    await tab.context().close()
  }
}

function bucketObject(media, url) {
  const { bucket, prefix } = media.config
  const path = decodeURIComponent(new URL(url, 'http://media.test').pathname.replace(/^\/uploads\//, ''))
  return { Bucket: bucket, Key: prefix + '/' + path }
}

async function directRead(media, url) {
  const result = await media.client.send(new GetObjectCommand(bucketObject(media, url)))
  return Buffer.from(await result.Body.transformToByteArray())
}

async function verifyImageBytes(media, site, url, dimensions) {
  const { bytes, headers } = await readPublic(site, url)
  assert.equal(headers.get('content-type'), 'image/png')
  assert.deepEqual(bytes, await directRead(media, url))
  const { width, height } = await sharp(bytes).metadata()
  assert.deepEqual([width, height], dimensions)
}

async function readPublic(site, url, { status = 200, method, headers } = {}) {
  const request = new URL(url, site)
  assert.equal(request.origin, site)
  const result = await fetch(request, { method, headers })
  assert.equal(result.status, status, request.pathname)
  return { bytes: Buffer.from(await result.arrayBuffer()), headers: result.headers }
}

async function verifyEditor({ browser, admin, author, origin, output, media, api, draftPath, createPage, enterEditor }, uploaded) {
  const title = 'Media verification image'
  const metadata = await api(admin, '/carta/assets/' + uploaded._id)
  const original = metadata._urls.original
  await verifyImageBytes(media, origin.site, original, [8, 8])
  const crop = { left: 1, top: 1, width: 4, height: 4 }
  const cropped = await api(admin, '/@apostrophecms/attachment/crop', {
    method: 'POST', data: { _id: uploaded._id, crop, annotate: true },
  })
  const croppedOriginal = cropped._urls.original
  assert.notEqual(croppedOriginal, original)
  await verifyImageBytes(media, origin.site, croppedOriginal, [4, 4])

  const image = await api(admin, draftPath('@apostrophecms/image'), {
    method: 'POST', data: { title, alt: title, attachment: { _id: uploaded._id } },
  })
  await api(admin, draftPath('@apostrophecms/image', image.aposDocId, '/publish'), { method: 'POST', data: {} })
  const page = await createPage(admin, 'Picker verification')
  const context = await browser.newContext({ storageState: await author.storageState() })
  const tab = await context.newPage()
  try {
    const frame = await enterEditor(tab, page)
    await frame.getByRole('button', { name: 'Add Content' }).first().click()
    await frame.getByText('Image', { exact: true }).click()
    await frame.getByText('media library', { exact: true }).click()
    const thumbnail = frame.getByRole('button', { name: image.title, exact: true })
    await thumbnail.waitFor()
    await tab.screenshot({ path: join(output, 'image-chooser.png'), fullPage: true })
    await thumbnail.click()
    await Promise.all([
      tab.waitForResponse(response => response.request().method() === 'PATCH' && response.url().includes(page.id) &&
        response.request().postDataJSON()?._patches && response.ok()),
      frame.getByRole('button', { name: 'Select Image', exact: true }).click(),
    ])
    const placed = frame.getByRole('main').getByRole('img', { name: image.title, exact: true })
    await placed.waitFor()
    await placed.evaluate(element => element.decode())
  } catch (error) {
    await tab.screenshot({ path: join(output, 'chooser-failure.png'), fullPage: true })
    throw error
  } finally {
    await context.close()
  }
  await api(admin, draftPath('@apostrophecms/page', page.id, '/publish'), { method: 'POST', data: {} })
  const publicTab = await browser.newPage()
  try {
    await publicTab.goto(origin.site + page.slug)
    const image = publicTab.getByRole('img', { name: title, exact: true })
    await image.evaluate(element => element.decode())
    assert.match(await image.getAttribute('srcset'), /\/uploads\/attachments\//)
  } finally {
    await publicTab.close()
  }

  const uploadPage = await createPage(admin, 'Native media upload verification')
  const editor = await browser.newContext({ storageState: await admin.storageState() })
  let nativeImage
  let nativeAttachment
  try {
    const tab = await editor.newPage()
    const frame = await enterEditor(tab, uploadPage)
    await frame.getByRole('button', { name: 'Add Content' }).first().click()
    await frame.getByText('Image', { exact: true }).click()
    const [response, pieceResponse] = await Promise.all([
      tab.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === uploadPath),
      tab.waitForResponse(response => response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/v1/@apostrophecms/image' &&
        response.request().postDataJSON()?.attachment?._id),
      frame.locator('.apos-image-widget input[type=file]').setInputFiles({ ...png, name: 'native-editor.png' }),
    ])
    assert.equal(response.status(), 200, await response.text())
    assert.equal(pieceResponse.status(), 200, await pieceResponse.text())
    nativeAttachment = await response.json()
    nativeImage = await pieceResponse.json()
    assert.equal(nativeImage.attachment._id, nativeAttachment._id)
    await verifyImageBytes(media, origin.site, nativeAttachment._urls.original, [8, 8])
    await frame.locator('main img').first().evaluate(element => element.decode())
  } finally {
    await editor.close()
  }
  const imageDraft = draftPath('@apostrophecms/image', nativeImage.aposDocId)
  await api(admin, imageDraft, { method: 'PATCH', data: { archived: true } })
  await readPublic(origin.site, nativeAttachment._urls.original, { status: 404 })
  const thumbnail = await readPublic(origin.site, nativeAttachment._urls['one-sixth'])
  assert.equal(thumbnail.headers.get('content-type'), 'image/png')
  await api(admin, imageDraft, { method: 'PATCH', data: { archived: false } })
  await verifyImageBytes(media, origin.site, nativeAttachment._urls.original, [8, 8])
}

async function verifyLifecycle({ admin, origin, media, api, draftPath, reconcile }, attachment) {
  const original = attachment._url
  const object = bucketObject(media, original)
  assert.deepEqual(await directRead(media, original), pdf.buffer)
  const current = await readPublic(origin.site, original)
  assert.deepEqual(current.bytes, pdf.buffer)
  assert.equal(current.headers.get('content-type'), pdf.mimeType)
  const etag = current.headers.get('etag')
  assert(etag)
  await readPublic(origin.site, original, { status: 304, headers: { 'if-none-match': etag } })
  const head = await readPublic(origin.site, original, { method: 'HEAD' })
  assert.equal(head.headers.get('content-length'), String(pdf.buffer.length))
  assert.equal(head.bytes.length, 0)
  const range = await readPublic(origin.site, original, { status: 206, headers: { range: 'bytes=0-7' } })
  assert.equal(range.headers.get('content-range'), `bytes 0-7/${pdf.buffer.length}`)
  assert.deepEqual(range.bytes, pdf.buffer.subarray(0, 8))
  await readPublic(origin.site, original, { status: 405, method: 'POST' })
  await readPublic(origin.site, '/uploads/attachments/absent.pdf', { status: 404 })

  const fileType = '@apostrophecms/file'
  const docs = []
  for (const title of ['Media file reference 1', 'Media file reference 2']) {
    const doc = await api(admin, draftPath(fileType), {
      method: 'POST', data: { title, attachment: { _id: attachment._id } },
    })
    docs.push(doc)
  }
  const archive = (doc, archived) => api(admin, draftPath(fileType, doc.aposDocId), { method: 'PATCH', data: { archived } })
  await archive(docs[0], true)
  await readPublic(origin.site, original)

  media.denyTagUpdates(object.Key)
  try {
    await archive(docs[1], true)
    assert.deepEqual((await media.client.send(new GetObjectTaggingCommand(object))).TagSet, [])
    assert.notEqual((await reconcile()).code, 0, 'Reconciliation must report the injected MinIO tag error.')
  } finally {
    media.denyTagUpdates(undefined)
  }
  for (let i = 0; i < 2; i++) {
    assert.equal((await reconcile()).code, 0, 'Media reconciliation failed.')
    await readPublic(origin.site, original, { status: 404, headers: { 'if-none-match': etag } })
  }
  await archive(docs[1], false)
  assert.deepEqual((await readPublic(origin.site, original)).bytes, pdf.buffer)
  await media.restart()
  assert.deepEqual((await readPublic(origin.site, original)).bytes, pdf.buffer)

  for (const doc of docs) {
    const path = origin.cms + '/api/v1/' + fileType + '/' + encodeURIComponent(doc.aposDocId)
    const draft = await admin.delete(path + '?aposMode=draft')
    assert.equal(draft.status(), 200, await draft.text())
    const published = await admin.delete(path + '?aposMode=published')
    assert([200, 404].includes(published.status()), await published.text())
  }
  await assert.rejects(media.client.send(new HeadObjectCommand(object)), error => error.$metadata?.httpStatusCode === 404)
}

export async function verifyMedia(context) {
  const { media } = context
  const { endpoint, bucket, prefix } = media.config
  const unrelated = prefix + '/private/verification.txt'
  await media.client.send(new PutObjectCommand({ Bucket: bucket, Key: unrelated, Body: 'private' }))
  assert.equal((await fetch(`${endpoint}/${bucket}?list-type=2`)).status, 403)
  assert.equal((await fetch(`${endpoint}/${bucket}/${unrelated}`)).status, 403)
  assert.equal((await fetch(`${endpoint}/${bucket}/${prefix}/attachments/unauthenticated.txt`, {
    method: 'PUT', body: 'denied',
  })).status, 403)
  const { image, file } = await verifyLoom(context)
  console.log('Verified bucket-backed Loom image and PDF input, previews, and viewer denial.')
  await verifyEditor(context, image)
  console.log('Verified native Editor upload, selection, crop, and published rendering.')
  await verifyLifecycle(context, file)
  console.log('Verified attachment archive repair, restore, restart, and removal in MinIO.')
}
