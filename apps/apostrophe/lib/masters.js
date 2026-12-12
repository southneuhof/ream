import * as c from '@carta/contracts'
import { articleCoverUrl } from './article-cover.js'
import { contentQueryFor, endpoint, escapeSearch, notFound, parse, RequestError, resultPage, routeId } from './http.js'

export const masterTypes = {
  projects: 'hkr-project',
  'project-categories': 'hkr-project-category',
  articles: 'hkr-article',
  'article-categories': 'hkr-article-category',
}

function asRecord(kind, req, doc) {
  const { title, slug, description, image, sourcePath, location, code, publishedOn, excerpt, externalUrl } = doc
  const categories = doc._categories ?? doc._category ?? []
  return {
    id: doc.aposDocId, title, slug, published: !!doc.lastPublishedAt, modified: !!doc.modified,
    locale: req.locale, urlPath: doc._url ? new URL(doc._url, req.baseUrl).pathname : null,
    categoryTitles: categories.map(category => category.title),
    ...({
      projects: { description: description ?? '', image: image ?? '', sourcePath: sourcePath ?? '', location: location ?? '', categoryId: categories[0]?.aposDocId ?? null },
      'project-categories': { code },
      articles: { publishedOn, excerpt: excerpt ?? '', thumbnail: articleCoverUrl(doc), externalUrl: externalUrl ?? '', categoryIds: categories.map(category => category.aposDocId) },
      'article-categories': { description: description ?? '' },
    })[kind],
  }
}

const find = (manager, req, criteria) => manager.find(req, criteria).archived(false).areas(false).permission('edit')
async function get(manager, req, id) {
  const doc = await find(manager, req, { aposDocId: id }).toObject()
  if (!doc) throw notFound()
  return doc
}

async function related(apos, req, kind, ids, field) {
  const matches = await find(apos.modules[masterTypes[kind]], req, { aposDocId: { $in: ids } }).relationships(false).toArray()
  const byId = new Map(matches.map(doc => [doc.aposDocId, doc._id]))
  if (byId.size !== ids.length) throw new RequestError(400, 'invalid-category', 'Choose an active category.', [{ path: [field], message: 'Choose an active category.' }])
  return ids.map(id => ({ _id: byId.get(id) }))
}

export async function masterPieceFields(apos, req, kind, input, current) {
  const { categoryId, categoryIds, ...fields } = input
  if (kind === 'projects' && Object.hasOwn(input, 'categoryId')) {
    fields._category = categoryId ? await related(apos, req, 'project-categories', [categoryId], 'categoryId') : []
  }
  if (kind === 'articles' && categoryIds) fields._categories = await related(apos, req, 'article-categories', categoryIds, 'categoryIds')
  if (kind === 'articles' && current?._coverImage?.length && Object.hasOwn(input, 'thumbnail') && input.thumbnail !== articleCoverUrl(current)) {
    fields._coverImage = []
  }
  if (kind === 'project-categories' && fields.code !== undefined) {
    const conflict = await find(apos.modules[masterTypes[kind]], req, { code: fields.code }).toObject()
    if (conflict && conflict.aposDocId !== current?.aposDocId) {
      throw new RequestError(409, 'duplicate-code', 'This code is already in use.', [{ path: ['code'], message: 'Use a unique code.' }])
    }
  }
  return fields
}

async function listTranslations(apos, kind, manager, draft, docs) {
  const byId = new Map(docs.map(doc => [doc.aposDocId, []]))
  if (kind === 'articles' || !docs.length) return byId

  const locales = Object.keys(apos.i18n.filterPrivateLocales(draft, apos.i18n.locales))
    .filter(locale => locale !== draft.locale)
  const families = { aposDocId: { $in: [...byId.keys()] } }
  const targets = await Promise.all(locales.map(async locale => {
    const target = draft.clone({ locale })
    const existing = await manager.find(target, families).archived(null).permission('view')
      .areas(false).relationships(false).attachments(false).toArray()
    return [target, new Map(existing.map(doc => [doc.aposDocId, doc]))]
  }))

  for (const [target, existing] of targets) {
    const canCreate = apos.permission.can(target, 'create', masterTypes[kind])
    for (const [id, options] of byId) {
      const doc = existing.get(id)
      if (!doc && canCreate) {
        options.push({ locale: target.locale, status: 'missing' })
      } else if (doc && !doc.archived && apos.permission.can(target, 'edit', doc)) {
        options.push({ locale: target.locale, status: doc.lastPublishedAt ? 'published' : 'draft' })
      }
    }
  }
  return byId
}

export function masterRoutes(self) {
  const manage = (schema, run, querySchema) => endpoint(schema, 'masters.manage', req => {
    const parsed = c.masterKinds.safeParse(req.params.kind)
    if (!parsed.success) throw notFound()
    const kind = parsed.data
    const query = contentQueryFor(req, querySchema)
    const draft = req.clone({ mode: 'draft' })
    return run(kind, self.apos.modules[masterTypes[kind]], draft, req, query)
  })

  const save = update => manage(c.master, async (kind, manager, draft, req) => {
    const input = parse(c.masterInputs[kind], req.body)
    const current = update ? await get(manager, draft, routeId(req, c.id)) : null
    const fields = await masterPieceFields(self.apos, draft, kind, kind === 'projects' ? { categoryId: null, ...input } : input, current)
    draft.body = current ? fields : { ...fields, slug: self.apos.util.slugify(input.title), visibility: 'public' }
    const saved = current
      ? await manager.restApiRoutes.patch(draft, current._id)
      : await manager.restApiRoutes.post(draft)
    if (kind !== 'articles') await manager.publish(draft, saved)
    if (!update) req.res.status(201)
    return asRecord(kind, draft, await get(manager, draft, saved.aposDocId))
  })

  return {
    families: manage(c.collection(c.masterFamily), async (kind, manager, draft, req, query) => {
      const { apos } = self
      const configured = apos.i18n.filterPrivateLocales(draft, apos.i18n.locales)
      const defaultLocale = apos.i18n.defaultLocale
      const locales = Object.keys(configured).sort((a, b) =>
        Number(b === defaultLocale) - Number(a === defaultLocale))
      const families = new Map()
      const byLocale = await Promise.all(locales.map(async locale => {
        const target = draft.clone({ locale })
        const docs = await manager.find(target).archived(null).permission('view')
          .areas(false).sort({ _id: 1 }).toArray()
        return { target, docs, ids: new Set(docs.map(doc => doc.aposDocId)) }
      }))
      for (const { target, docs } of byLocale) {
        for (const doc of docs) {
          if (doc.archived || !apos.permission.can(target, 'edit', doc)) continue
          const record = asRecord(kind, target, doc)
          const family = families.get(record.id)
          if (family) family.variants.push(record)
          else families.set(record.id, { ...record, variants: [], missingLocales: [] })
        }
      }
      const search = new RegExp(escapeSearch(query.search ?? ''), 'i')
      const matches = [...families.values()].filter(family =>
        search.test(family.title) || family.variants.some(record => search.test(record.title)))
      const direction = query.sort === 'desc' ? -1 : 1
      matches.sort((a, b) => direction * a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
      const offset = (query.page - 1) * query.limit
      const page = matches.slice(offset, offset + query.limit)
      for (const family of page) {
        family.missingLocales = byLocale.filter(({ target, ids }) =>
          !ids.has(family.id) && apos.permission.can(target, 'create', masterTypes[kind])).map(({ target }) => target.locale)
      }
      return resultPage(page, matches.length, query)
    }, c.collectionQuery),
    list: manage(c.collection(c.master), async (kind, manager, draft, req, query) => {
      const criteria = query.search ? { title: new RegExp(escapeSearch(query.search), 'i') } : {}
      const cursor = find(manager, draft, criteria).sort({ title: query.sort === 'asc' ? 1 : -1, _id: 1 }).perPage(query.limit).page(query.page)
      const total = await cursor.toCount()
      const docs = await cursor.toArray()
      const translations = await listTranslations(self.apos, kind, manager, draft, docs)
      return resultPage(docs.map(doc => ({ ...asRecord(kind, draft, doc), translations: translations.get(doc.aposDocId) })), total, query)
    }, c.contentListQuery),
    detail: manage(c.master, async (kind, manager, draft, req) => asRecord(kind, draft, await get(manager, draft, routeId(req, c.id)))),
    create: save(false),
    update: save(true),
    localize: manage(c.master, async (kind, manager, draft, req) => {
      const { toLocale } = parse(c.masterLocalization, req.body)
      const locales = self.apos.i18n.filterPrivateLocales(req, self.apos.i18n.locales)
      if (toLocale === req.locale || !Object.hasOwn(locales, toLocale)) {
        throw new RequestError(400, 'invalid-locale', 'Choose another configured content language.')
      }
      const id = routeId(req, c.id)
      const source = await manager.findOneForLocalizing(draft, { aposDocId: id, archived: false })
      if (!source) throw notFound()
      try {
        await manager.localize(draft, source, toLocale)
      } catch (error) {
        if (error.name !== 'conflict') throw error
        throw new RequestError(409, 'already-localized', 'A version already exists in this language.')
      }
      const target = draft.clone({ locale: toLocale })
      req.res.status(201)
      return asRecord(kind, target, await get(manager, target, id))
    }),
    delete: manage(c.deletion, async (kind, manager, draft, req) => {
      const current = await get(manager, draft, routeId(req, c.id))
      draft.body = { archived: true }
      await manager.restApiRoutes.patch(draft, current._id)
      return { deleted: true }
    }),
  }
}
