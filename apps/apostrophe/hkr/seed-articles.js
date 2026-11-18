import { articleRichTextOptions } from '../modules/hkr-article/index.js'

const source = new URL('https://hkrealtindo.com')

export async function seedArticles(apos, req, fixture, { pages, listing } = {}) {
  if (!fixture?.slug || !fixture?.title) {
    throw new Error('The HKR fixture must include the sample article and its slug.')
  }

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

  const richText = apos.modules['@apostrophecms/rich-text-widget']
  for (const item of bySlug.values()) {
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const publishedOn = typeof item.created_at === 'string' ? item.created_at.slice(0, 10) : ''
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(publishedOn)) continue
    const isSample = item.slug === fixture.slug
    const originalUrl = new URL('/article/' + encodeURIComponent(item.slug), source).href
    const sources = [{ sourceKey: item.slug }, { slug: item.slug }]
    if (!isSample) sources.push({ externalUrl: originalUrl })
    if (await articles.find(req, { $or: sources }).toObject()) continue
    const articleCategories = (item.categories ?? [])
      .map(category => categoryDocs.get(apos.util.slugify(categoryTitle(category))))
      .filter(Boolean)
    const body = isSample && richText.sanitizeRichText(item.content ?? '', articleRichTextOptions)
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
      ...(isSample ? {
        body: {
          metaType: 'area',
          _id: apos.util.generateId(),
          items: body ? [{ _id: apos.util.generateId(), metaType: 'widget', type: '@apostrophecms/rich-text', content: body }] : [],
        },
      } : {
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
