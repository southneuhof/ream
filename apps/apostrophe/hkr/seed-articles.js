import { readFile } from 'node:fs/promises'
import { articleRichTextOptions } from '../modules/hkr-article/index.js'
import { createArticleImageImporter } from './article-images.js'

const source = new URL('https://hkrealtindo.com')
const originalArticleUrl = slug => new URL('/article/' + encodeURIComponent(slug), source).href
const readBodies = async () => JSON.parse(await readFile(new URL('./article-bodies.json', import.meta.url), 'utf8'))

function articleContent(apos, html) {
  const richText = apos.modules['@apostrophecms/rich-text-widget']
  const content = richText.sanitizeRichText(html ?? '', articleRichTextOptions)
  return richText.isEmptyRichText(content) && !content.includes('/hkr/media/') ? '' : content
}

async function articleBody(apos, importer, req, title, content, areaId = apos.util.generateId()) {
  const body = importer.convert({
    _id: areaId,
    metaType: 'area',
    items: [{ _id: apos.util.generateId(), metaType: 'widget', type: '@apostrophecms/rich-text', content }],
  }, { title, locale: req.locale })
  await importer.saveImages()
  return body
}

async function backfillArticle(apos, importer, articles, req, originalDraft, originalUrl, content, apply = true) {
  return apos.lock.withLock(`@apostrophecms/${originalDraft._id}`, async () => {
    const draft = await articles.find(req, { _id: originalDraft._id, sourceKey: originalDraft.sourceKey }).archived(false).toObject()
    if (!draft || (draft.advisoryLock &&
        new Date(draft.advisoryLock.updatedAt) >= apos.doc.getAdvisoryLockExpiration())) return 0
    const publishedReq = req.clone({ mode: 'published' })
    const published = await articles.find(publishedReq, { aposDocId: draft.aposDocId }).archived(false).toObject()
    // Update each existing version independently. A draft can contain other unpublished changes.
    const versions = [[publishedReq, published], [req, draft]].filter(([, doc]) =>
      doc?.externalUrl === originalUrl && !doc.body?.items?.length)
    if (apply && versions.length) {
      const body = await articleBody(apos, importer, req, draft.title, content, draft.body?._id ?? published?.body?._id)
      for (const [versionReq, doc] of versions) {
        await articles.update(versionReq, { ...doc, externalUrl: '', body: { ...body, _id: doc.body?._id ?? body._id } })
      }
    }
    return versions.length
  })
}

export async function backfillImportedArticleBodies(apos, req, apply = false) {
  const articles = apos.modules['hkr-article']
  const importer = await createArticleImageImporter(apos)
  let versions = 0
  for (const [sourceKey, html] of Object.entries(await readBodies())) {
    const draft = await articles.find(req, { sourceKey }).archived(false).toObject()
    if (!draft) continue
    const content = articleContent(apos, html)
    if (content) versions += await backfillArticle(apos, importer, articles, req, draft, originalArticleUrl(sourceKey), content, apply)
  }
  return versions
}

export async function seedArticles(apos, req, fixture, { pages, listing } = {}) {
  if (!fixture?.slug || !fixture?.title) {
    throw new Error('The HKR fixture must include the sample article and its slug.')
  }

  const bodies = await readBodies()
  const importer = await createArticleImageImporter(apos)
  const categories = apos.modules['hkr-article-category']
  const articles = apos.modules['hkr-article']
  const articleIndex = await apos.page.find(req, { type: 'hkr-article-page', sourcePath: '/article' }).archived(null).toObject() ??
    await apos.page.find(req, { slug: '/article' }).toObject()
  if (articleIndex?.type && articleIndex.type !== 'hkr-article-page') {
    throw new Error('The /article URL belongs to another page.')
  }
  if (!articleIndex) {
    const page = await apos.page.insert(req, '_home', 'lastChild', {
      title: 'Artikel',
      slug: '/article',
      sourcePath: '/article',
      type: 'hkr-article-page',
      visibility: 'public',
    })
    await apos.page.publish(req, page)
  }

  const legacySections = Object.values(pages ?? {}).flatMap(page => page.sections ?? [])
  const listSections = legacySections.filter(section => section.type === 'article-list')
  const highlights = legacySections
    .filter(section => section.type === 'article-highlights')
    .flatMap(section => section.data?.article ?? [])
  const previews = [...(Array.isArray(listing) ? listing : listing?.data ?? []), ...highlights]
  const bySlug = new Map(previews.filter(article => article?.slug).map(article => [article.slug, article]))
  bySlug.set(fixture.slug, fixture)

  const categorySources = [
    ...listSections.flatMap(section => section.data?.articleCategory ?? []),
    ...Array.from(bySlug.values()).flatMap(article => article.categories ?? []),
  ]
  const categoryDocs = new Map()
  for (const category of categorySources) {
    const title = categoryTitle(category)
    if (!title) continue
    const slug = apos.util.slugify(title)
    if (!slug || categoryDocs.has(slug)) continue

    let doc = await categories.find(req, { $or: [{ sourceKey: slug }, { title }] }).toObject()
    if (!doc) {
      doc = await categories.insert(req, {
        ...categories.newInstance(),
        title,
        slug,
        sourceKey: slug,
        description: typeof category?.description === 'string' ? category.description : '',
        visibility: 'public',
      })
      await apos.doc.publish(req, doc)
    }
    categoryDocs.set(slug, doc)
  }

  for (const item of bySlug.values()) {
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const publishedOn = typeof item.created_at === 'string' ? item.created_at.slice(0, 10) : ''
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(publishedOn)) continue
    const isSample = item.slug === fixture.slug
    const originalUrl = originalArticleUrl(item.slug)
    const sources = [{ sourceKey: item.slug }, { slug: item.slug }]
    if (!isSample) sources.push({ externalUrl: originalUrl })
    const content = articleContent(apos, isSample ? item.content ?? bodies[item.slug] : bodies[item.slug])
    const existing = await articles.find(req, { $or: sources }).toObject()
    if (existing) {
      if (content && existing.sourceKey === item.slug) {
        await backfillArticle(apos, importer, articles, req, existing, originalUrl, content)
      }
      continue
    }
    const articleCategories = (item.categories ?? [])
      .map(category => categoryDocs.get(apos.util.slugify(categoryTitle(category))))
      .filter(Boolean)
    const doc = await articles.insert(req, {
      ...articles.newInstance(),
      title,
      slug: item.slug,
      sourceKey: item.slug,
      excerpt: item.excerpt ?? '',
      thumbnail: item.thumbnail ?? '',
      publishedOn,
      _categories: articleCategories,
      visibility: 'public',
      ...(content ? { body: await articleBody(apos, importer, req, title, content) } : {
        externalUrl: originalUrl,
      }),
    })
    await apos.doc.publish(req, doc)
  }
}

function categoryTitle(category) {
  if (typeof category === 'string') return category.trim()
  return (category?.name ?? category?.title ?? category?.translations?.find(item => item.language === 'id')?.name ?? '').trim()
}
