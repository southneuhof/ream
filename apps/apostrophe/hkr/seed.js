import { readFile } from 'node:fs/promises'
import { richTextOptions } from '../modules/widgets/fields.js'
import { extraSectionFields } from './extra-sections.js'
import { formFields } from './form-fields.js'
import { backfillSourcePaths, localeForLanguage } from './destinations.js'

const liveOrigin = 'https://hkrealtindo.com'

function cleanText(value) {
  return typeof value === 'string' ? value
    .replaceAll(/<\/?(?:p|div|li|br)\b[^>]*>/gi, ' ')
    .replaceAll(/<[^>]*>/g, '')
    .replaceAll(/&(?:nbsp|amp|quot|ldquo|rdquo|rsquo|lsquo|ndash|mdash);/g, match => ({
      '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&ldquo;': '“', '&rdquo;': '”',
      '&rsquo;': '’', '&lsquo;': '‘', '&ndash;': '–', '&mdash;': '—',
    }[match]))
    .trim() : ''
}

function embedSource(markup) {
  return typeof markup === 'string' ? markup.match(/\bsrc=["']([^"']+)/i)?.[1]?.replaceAll('&amp;', '&') || '' : ''
}

function mediaSource(value) {
  return typeof value === 'string' && !value.startsWith('<') ? value : ''
}

function makeLink(value, localRoutes) {
  if (!value || typeof value !== 'string') return ''
  if (value.startsWith('#') || /^(?:mailto|tel):/i.test(value)) return value
  const input = /^[a-z\d-]+(?:\.[a-z\d-]+)+\//i.test(value) ? 'https://' + value : value
  let url
  try {
    url = new URL(input, liveOrigin)
  } catch {
    return ''
  }
  if (!['http:', 'https:'].includes(url.protocol)) return ''
  if (url.origin !== liveOrigin) return url.href
  return localRoutes.has(url.pathname) || url.pathname.startsWith('/hkr/')
    ? url.pathname + url.search + url.hash
    : url.href
}

function arrayItem(apos, value) {
  return { ...value, _id: apos.util.generateId() }
}

async function ensurePiece(manager, req, criteria, fields) {
  const current = await manager.find(req, criteria).toObject()
  if (current) return current
  const doc = await manager.insert(req, { ...manager.newInstance(), ...fields })
  await manager.publish(req, doc)
  return doc
}

async function seedProjects(apos, req, pages, localRoutes) {
  const categories = new Map()
  const projects = new Map()
  const sources = Object.values(pages).flatMap(page => page.sections)
  for (const section of sources) {
    for (const category of section.data?.filter?.category ?? []) {
      if (categories.has(category.code)) continue
      const title = category.name_id || category.name || category.code
      const doc = await ensurePiece(apos.modules['hkr-project-category'], req, { code: category.code }, { title, code: category.code })
      categories.set(category.code, doc)
    }
  }
  const records = new Map()
  for (const section of sources) {
    for (const project of section.data?.projects ?? []) {
      const sourcePath = makeLink(project.url, localRoutes)
      if (!project.title) continue
      const key = sourcePath || project.title
      records.set(key, { ...records.get(key), ...project, sourcePath })
    }
  }
  for (const [key, project] of records) {
    const category = categories.get(project.category ?? project.meta?.category)
    const title = cleanText(project.title)
    const criteria = project.sourcePath ? { sourcePath: project.sourcePath } : { sourcePath: '', title }
    const doc = await ensurePiece(apos.modules['hkr-project'], req, criteria, {
      title,
      sourcePath: project.sourcePath,
      image: mediaSource(project.media),
      location: cleanText(project.location ?? project.meta?.location),
      description: cleanText(project.description),
      _category: category ? [category] : [],
    })
    projects.set(key, doc.aposDocId)
  }
  return { projects, projectCategories: categories }
}

function sectionFields(apos, path, section, {
  projects, projectCategories, articleCategories, localRoutes, shell, locale, hasContact, projectRoutes,
}) {
  const link = value => makeLink(value, localRoutes)
  const entry = data => ({
    title: cleanText(data?.title),
    subtitle: cleanText(data?.subtitle),
    description: cleanText(data?.description || data?.content),
    image: mediaSource(data?.media),
    link: link(data?.url),
    linkLabel: cleanText(data?.url_text),
    attachment: link(data?.attachment),
  })
  const items = (values, map = entry) => (values ?? []).map(value => arrayItem(apos, map(value)))
  const { type, meta = {}, data = {} } = section
  const content = data.header ?? data.content ?? data.contents?.[0] ?? {}
  const rich = apos.modules['@apostrophecms/rich-text-widget']
  const fields = {
    type,
    _id: apos.util.generateId(),
    metaType: 'widget',
  }
  const heading = {
    title: cleanText(content.title),
    subtitle: cleanText(content.subtitle),
    body: rich.sanitizeRichText(content.description || '', richTextOptions),
    link: link(content.url),
    linkLabel: cleanText(content.url_text),
  }
  const withMedia = {
    image: mediaSource(content.media),
    video: content.media_type === 'video',
    embed: embedSource(content.media),
  }
  const projectIds = () => [...new Set((data.projects ?? []).map(project =>
    projects.get(makeLink(project.url, projectRoutes) || project.title)).filter(Boolean))]
  const filterCategoriesIds = data.filter?.category?.map(category => projectCategories.get(category.code)?.aposDocId).filter(Boolean) ?? []
  const categoryIds = records => (records ?? []).map(category =>
    articleCategories.get(category.id) ?? articleCategories.get(category.name)).filter(Boolean)
  switch (type) {
    case 'hero-banner-two':
    case 'general-hero-banner':
      return {
        ...fields, projectsIds: projectIds(), filterCategoriesIds, hideContactButton: type === 'general-hero-banner' && !hasContact,
        slides: items(data.banner, item => ({
          ...entry(item), video: item.media_type === 'video',
          mobileImage: mediaSource(item.meta?.mobile_image || item.meta?.mobile_media || item.meta?.image_mobile),
          logo: mediaSource(item.meta?.logo),
        })),
      }
    case 'general-banner':
      return { ...fields, ...heading, background: mediaSource(meta.background_image), overlay: !!meta.add_overlay }
    case 'content-default':
      return {
        ...fields, ...heading, ...withMedia, align: meta.content_align || 'left',
        width: meta.width_preset || 'xl', layout: meta.layout_direction || 'vertical',
        imageFirst: meta.content_order === 'image-text', outlineImage: !meta.remove_outline_on_images,
        linkAlign: meta.url_justify || 'left',
      }
    case 'text-banner':
      return { ...fields, ...heading, ...withMedia }
    case 'carousel':
      return {
        ...fields, ...heading, items: items(data.gallery), timeline: meta.type === 'timeline',
        navigation: meta.navigation_position || 'bottom', namedTabs: !!meta.use_title_as_navigation,
        preserveAspect: !!meta.preserve_aspect_ratio,
      }
    case 'project-highlight-list':
    case 'project-list':
      return { ...fields, ...heading, projectsIds: projectIds(), filterCategoriesIds, filters: !!meta.enable_filter }
    case 'article-highlights':
      return {
        ...fields, ...heading,
        anyCategoriesIds: categoryIds(meta.article_categories_or),
        allCategoriesIds: categoryIds(meta.article_categories_and),
      }
    case 'article-list':
      return {
        ...fields,
        mainCategoriesIds: categoryIds(meta.article_categories_main),
        filterCategoriesIds: categoryIds(meta.article_categories_filter),
      }
    case 'project-categories':
      return {
        ...fields,
        items: items(data.gallery, item => ({
          ...entry(item),
          link: item.url_text ? '/bisnis-kami?category=' + encodeURIComponent(item.url_text) : '/bisnis-kami',
        })),
      }
    case 'testimonials':
      return {
        ...fields, ...heading,
        items: items(data.gallery, item => ({
          ...entry(item), body: rich.sanitizeRichText(item.description || '', richTextOptions),
        })),
      }
    case 'content-banner':
      return { ...fields, ...heading, background: mediaSource(meta.background_image), overlay: !!meta.add_overlay, items: items(data.gallery) }
    case 'popup-banner':
      return { ...fields, image: withMedia.image, link: heading.link, showOnce: !!meta.show_once }
    case 'product-showcase':
      return {
        ...fields, ...heading,
        groups: items(data.productType, group => ({
          title: cleanText(group.name),
          tabs: items(group.sections, tab => ({
            ...entry(tab.content), title: cleanText(tab.name),
            contentTitle: cleanText(tab.content?.title),
            linkLabel: cleanText(tab.content?.url_text),
            embed: embedSource(tab.content?.media),
            items: items(tab.gallery),
            features: items(tab.feature, item => ({ ...entry(item), icon: /^ri-[\w-]+$/.test(item.media) ? item.media : '', image: '' })),
          })),
        })),
      }
    case 'location-map':
      return {
        ...fields, ...heading, embed: embedSource(data.embed),
        groups: items(data.childSections, group => ({ title: cleanText(group.name), items: items(group.gallery) })),
      }
    case 'calculator': {
      const options = code => items(data.calculatorType?.fields?.find(field => field.code === code)?.data, item => ({
        title: cleanText(item.label), value: Number(item.value),
      }))
      return { ...fields, ...heading, prices: options('tipe_unit'), deposits: options('down_payment'), terms: options('lama_angsuran') }
    }
    case 'data-list': {
      const row = item => ({
        ...entry(item), requestAccess: !!item.status,
        body: rich.sanitizeRichText(item.description || '', richTextOptions),
        requestLink: item.status ? link((shell.documentRequestMenuPath || '/kontak/permohonan-dokumen') + '?nama_dokumen=' + encodeURIComponent(item.title || '')) : '',
      })
      return {
        ...fields, ...heading, title: cleanText(meta.title || content.title), searchable: !!meta.searchable,
        layout: meta.type || 'list', width: meta.width_preset || 'xl', ratio: meta.media_aspect_ratio || '2/3',
        hideOutline: !!meta.hide_outline, collapsible: !!meta.collapsible, closed: !!meta.closed_on_initial,
        groups: items(data.childSections, group => ({
          title: cleanText(group.name),
          items: items(group.contents, row),
        })),
      }
    }
    case 'form':
      return { ...fields, ...heading, ...formFields(path, section, { cleanText, items, entry, link, locale }) }
    case 'floating-contact-button':
      return { ...fields, items: items(data.profile) }
    case 'management-directory':
      return {
        ...fields, title: cleanText(data.title),
        tabs: items(data.tabs, tab => ({
          title: cleanText(tab.title),
          profiles: items(tab.profiles, profile => ({
            title: cleanText(profile.name), role: cleanText(profile.role), image: mediaSource(profile.image),
            bio: rich.sanitizeRichText(profile.bio || '', richTextOptions),
          })),
        })),
      }
    default: {
      const extra = extraSectionFields(type, { data, meta, fields, heading, entry, items, rich, richTextOptions, link, mediaSource, embedSource, cleanText })
      if (extra) return extra
      throw new Error(`Missing HKR section conversion for ${type} on ${path}`)
    }
  }
}

async function ensurePage(apos, req, slug, title, fields = {}, titles = new Map()) {
  const current = await apos.page.find(req, { type: 'hkr-page', sourcePath: slug }).archived(null).toObject() ??
    await apos.page.find(req, { slug }).toObject()
  if (current) return current
  const parentPath = slug.slice(0, slug.lastIndexOf('/')) || '/'
  let parent = await apos.page.find(req, { type: 'hkr-page', sourcePath: parentPath }).archived(null).toObject() ??
    await apos.page.find(req, { slug: parentPath }).toObject()
  if (!parent) {
    const parentTitle = titles.get(parentPath) || parentPath.split('/').at(-1).replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase())
    parent = await ensurePage(apos, req, parentPath, parentTitle, { navigationGroup: true }, titles)
  }
  const page = await apos.page.insert(req, parent._id, 'lastChild', {
    ...apos.modules['hkr-page'].newInstance(),
    title,
    slug,
    sourcePath: slug,
    ...fields,
  })
  await apos.page.publish(req, page)
  return page
}

function menuTitles(menu, parent = '') {
  return menu.flatMap(item => {
    const path = parent + '/' + item.slug
    return [[path, item.name], ...menuTitles(item.children ?? [], path)]
  })
}

function mainArea(apos, path, entry, context) {
  return {
    _id: apos.util.generateId(),
    metaType: 'area',
    items: entry.sections.map(section => sectionFields(apos, path, section, {
      ...context, hasContact: entry.sections.some(section => section.type === 'form'),
    })),
  }
}

// Import the English directory through the same native document families
// used by the source widgets. Preserve any translation an editor has started.
async function seedEnglishMasters(apos, source, target, pages, context) {
  const locale = target.locale
  const localized = new Set()
  async function copy(manager, docId, fields) {
    if (!docId || localized.has(docId)) return
    localized.add(docId)
    const criteria = { aposDocId: docId }
    if (await manager.find(target, criteria).archived(null).toObject()) return
    const original = await manager.find(source, criteria).toObject()
    if (!original) return
    const draft = await manager.localize(source, { ...original, ...fields }, locale)
    await manager.publish(target, draft)
  }

  const sections = Object.values(pages).flatMap(page => page.sections)
  for (const { data } of sections) {
    for (const category of data?.filter?.category ?? []) {
      await copy(apos.modules['hkr-project-category'], context.projectCategories.get(category.code)?.aposDocId,
        { title: category.name_en || category.name || category.code })
    }
    for (const category of data?.articleCategory ?? []) {
      await copy(apos.modules['hkr-article-category'], context.articleCategories.get(category.id), { title: category.name })
    }
  }
  for (const { data } of sections) {
    for (const project of data?.projects ?? []) {
      const key = makeLink(project.url, context.projectRoutes) || project.title
      await copy(apos.modules['hkr-project'], context.projects.get(key), {
        title: cleanText(project.title),
        description: cleanText(project.description),
        location: cleanText(project.location ?? project.meta?.location),
      })
    }
  }

  const index = await apos.page.find(source, { type: 'hkr-article-page' }).toObject()
  if (index && !await apos.page.find(target, { aposDocId: index.aposDocId }).archived(null).toObject()) {
    const draft = await apos.page.localize(source, { ...index, title: 'Articles' }, locale)
    await apos.page.publish(target, draft)
  }
}

async function seedEnglish(apos, source, pages, menu, context) {
  const englishLocale = localeForLanguage(apos, 'en')
  const draft = source.clone({ locale: englishLocale })
  await seedEnglishMasters(apos, source, draft, pages, context)
  const titles = new Map(menuTitles(menu))
  const seeded = new Map()

  async function ensure(path) {
    if (path === '/') return
    if (seeded.has(path)) return seeded.get(path)
    await ensure(path.slice(0, path.lastIndexOf('/')) || '/')
    const base = await apos.page.find(source, { type: 'hkr-page', sourcePath: path }).archived(null).toObject()
    if (base?.type !== 'hkr-page') throw new Error('English page has no HKR source page: ' + path)
    if (base.archived) return
    const _id = base.aposDocId + ':' + englishLocale + ':draft'
    let page = await apos.page.find(draft, { _id }).archived(null).toObject()
    if (!page) {
      const entry = pages[path]
      page = await apos.page.localize(source, {
        ...base,
        title: entry?.title || titles.get(path) || base.title,
        navigationGroup: !entry,
        main: entry ? mainArea(apos, path, entry, context) : { _id: apos.util.generateId(), metaType: 'area', items: [] },
      }, englishLocale)
      await apos.page.publish(draft, page)
    }
    seeded.set(path, page)
    return page
  }

  for (const path of Object.keys(pages)) await ensure(path)
}

export async function seedHkr(apos, { mediaDemo = false } = {}) {
  const [snapshot, site] = await Promise.all(['content.json', 'website-pages.json'].map(async name =>
    JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'))))
  const allPages = { ...snapshot.pages, ...site.id.pages }
  const pages = mediaDemo ? Object.fromEntries(['/beranda', '/hubungan-investor/presentasi-perusahaan']
    .map(path => [path, allPages[path]])) : allPages
  const english = mediaDemo ? { '/beranda': site.en.pages['/beranda'] } :
    Object.fromEntries(Object.entries(site.en.pages).filter(([, page]) => page.sections.length))
  const article = mediaDemo ? pages['/beranda'].sections.find(section => section.type === 'article-highlights')
    .data.article.find(item => item.slug === 'manajemen-walkthrough') : snapshot.article
  const articlePath = '/article/' + article.slug

  const req = apos.task.getReq({ locale: localeForLanguage(apos, 'id'), mode: 'draft' })
  await backfillSourcePaths(apos)
  const projectPages = mediaDemo ? pages : snapshot.pages
  const projectRoutes = new Set([...Object.keys(projectPages), articlePath, '/'])
  const localRoutes = new Set([...Object.keys(pages), articlePath, '/'])
  const { projects, projectCategories } = await seedProjects(apos, req, projectPages, projectRoutes)
  const { seedArticles } = await import('./seed-articles.js')
  await seedArticles(apos, req, article, mediaDemo ? {} : { pages: snapshot.pages, listing: snapshot.listing })
  const articleCategories = new Map((await apos.modules['hkr-article-category'].find(req).toArray()).map(category => [category.title, category.aposDocId]))
  for (const entry of Object.values(pages)) {
    for (const section of entry.sections) {
      for (const [key, categories] of Object.entries(section.meta ?? {})) {
        if (!key.startsWith('article_categories_') || !Array.isArray(categories)) continue
        for (const category of categories) {
          const id = articleCategories.get(category.name)
          if (id && category.id) articleCategories.set(category.id, id)
        }
      }
    }
  }
  const context = { projects, projectCategories, articleCategories, localRoutes, projectRoutes, shell: snapshot.shell, locale: 'id' }
  const titles = new Map(menuTitles(site.id.menu))
  const pageIds = []
  for (const [slug, entry] of Object.entries(pages)) {
    const page = await ensurePage(apos, req, slug, entry.title, { main: mainArea(apos, slug, entry, context) }, titles)
    pageIds.push(page.aposDocId)
  }
  await seedEnglish(apos, req, english, site.en.menu, { ...context, locale: 'en' })
  console.log(`HK Realtindo has ${Object.keys(pages).length} Indonesian pages and ${Object.keys(english).length} English pages.`)
  if (mediaDemo) {
    const piece = await apos.modules['hkr-article'].find(req, { sourceKey: article.slug }).toObject()
    return [...pageIds, ...projects.values(), piece.aposDocId]
  }
}
