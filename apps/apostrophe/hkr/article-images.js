import { createHash } from 'node:crypto'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseDocument } from 'htmlparser2'
import { hkrFixtureMediaSource } from './fixture-media.js'

const richTextType = '@apostrophecms/rich-text'
const imageType = '@apostrophecms/image'
const fixtureSource = /^\/hkr\/media\/([a-z0-9][a-z0-9.-]*\.(?:jpe?g|png|gif|webp|avif))$/

function stableId(...parts) {
  return 'h' + createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24)
}

async function ensureImage(apos, req, source, file, { title, alt, id }) {
  await apos.lock.withLock(`hkr:article-image:${id}`, async () => {
    const draftId = `${id}:${req.locale}:draft`
    const publishedId = `${id}:${req.locale}:published`
    const draft = await apos.doc.db.findOne({ _id: draftId })
    const published = await apos.doc.db.findOne({ _id: publishedId })
    if (draft && published) return
    if (draft) {
      await apos.image.publish(req, draft, { autopublishing: true })
      return
    }
    const attachmentId = stableId('hkr-article-attachment', file)
    const attachment = published?.attachment ?? await apos.attachment.db.findOne({ _id: attachmentId }) ??
      await apos.attachment.insert(req, { name: file, path: join(source, file) }, { attachmentId })
    await apos.image.insert(req, {
      ...apos.image.newInstance(),
      ...(published ? { title: published.title, slug: published.slug, alt: published.alt } : { title, alt, slug: id }),
      _id: draftId,
      attachment,
    })
  })
}

export async function createArticleImageImporter(apos) {
  const source = hkrFixtureMediaSource()
  const files = new Set((await readdir(source, { withFileTypes: true })).filter(entry => entry.isFile()).map(entry => entry.name))
  const richText = apos.modules['@apostrophecms/rich-text-widget']
  const assets = new Map()

  function convert(body, { title, locale }) {
    if (!body?.items?.length) return body
    let changed = false
    let imageNumber = 0
    const items = body.items.flatMap(widget => {
      if (widget?.type !== richTextType || !widget.content?.includes('/hkr/media/')) return [widget]
      const converted = []
      let cursor = 0
      let textIndex = 0
      const occurrences = new Map()
      const { children } = parseDocument(widget.content, { withStartIndices: true, withEndIndices: true })
      for (const paragraph of children) {
        if (paragraph.name !== 'p') continue
        const content = paragraph.children.filter(node => node.type !== 'text' || node.data.trim())
        const [image] = content
        if (content.length !== 1 || image.name !== 'img') continue
        const [, file] = image.attribs.src?.match(fixtureSource) ?? []
        if (!files.has(file)) continue
        changed = true
        imageNumber++
        appendText(widget.content.slice(cursor, paragraph.startIndex))
        cursor = paragraph.endIndex + 1

        const id = stableId('hkr-article-image', file)
        const assetKey = `${id}:${locale}`
        if (!assets.has(assetKey)) {
          assets.set(assetKey, { file, id, locale, title: `${title} ${imageNumber}`, alt: image.attribs.alt ?? '' })
        }
        const occurrence = occurrences.get(file) ?? 0
        occurrences.set(file, occurrence + 1)
        converted.push({
          _id: stableId('hkr-article-image-widget', widget._id, file, occurrence),
          metaType: 'widget',
          type: imageType,
          imageIds: [id],
          linkTo: 'none',
        })
      }
      if (!converted.length) return [widget]
      appendText(widget.content.slice(cursor))
      if (!textIndex) {
        converted[0]._id = widget._id
        if (widget.anchorId) converted[0].anchorId = widget.anchorId
      }
      return converted

      function appendText(content) {
        if (!content.trim()) return
        converted.push({
          ...(textIndex === 0 ? widget : {
            _id: stableId('hkr-article-text-widget', widget._id, textIndex),
            metaType: 'widget',
            type: richTextType,
          }),
          content,
          permalinkIds: richText.getPermalinkIds(content),
          imageIds: richText.getImageIds(content),
        })
        textIndex++
      }
    })
    return changed ? { ...body, items } : body
  }

  async function saveImages() {
    for (const asset of assets.values()) {
      const req = apos.task.getReq({ locale: asset.locale, mode: 'draft' })
      await ensureImage(apos, req, source, asset.file, asset)
    }
    assets.clear()
  }

  return { convert, saveImages, get assetCount() { return assets.size } }
}

export async function migrateArticleImages(apos, apply) {
  const importer = await createArticleImageImporter(apos)
  const documents = new Map()
  const versions = new Map()
  const articleIds = new Set()
  await apos.migration.eachDoc({ type: 'hkr-article' }, doc => {
    articleIds.add(doc.aposDocId)
    const locale = apos.docVersions.getLocale(doc)
    const body = importer.convert(doc.body, { title: doc.title, locale })
    if (body !== doc.body) documents.set(doc._id, body)
  })
  const req = apos.task.getReq()
  const criteria = { docId: { $in: [...articleIds] } }
  await apos.docVersions.rewriteVersions(req, criteria, version => {
    const body = importer.convert(version.doc.body, { title: version.doc.title, locale: version.locale })
    if (body !== version.doc.body) versions.set(version._id, body)
    return null
  })
  const result = { documents: documents.size, versions: versions.size, assets: importer.assetCount }
  if (apply) {
    await importer.saveImages()
    for (const [_id, body] of documents) {
      await apos.doc.db.updateOne({ _id }, { $set: { body } })
    }
    await apos.docVersions.rewriteVersions(req, { _id: { $in: [...versions.keys()] } }, version => ({
      doc: { ...version.doc, body: versions.get(version._id) },
    }))
  }
  return result
}
