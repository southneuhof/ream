import { pageTypes, may } from '../policy.js'
import { dateInZone } from './dates.js'

const contentTypes = [...pageTypes, 'hkr-article']
const documentFields = {
  aposDocId: 1, aposLocale: 1, aposMode: 1, type: 1, title: 1, slug: 1, updatedAt: 1,
  createdAt: 1, visibility: 1, navigationGroup: 1, archived: 1,
}

export function normalizedUrl(value, origin) {
  try {
    const url = new URL(value, origin)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
    return url.origin + pathFromUrl(url.href)
  } catch {
    return null
  }
}

function pathFromUrl(value) {
  return new URL(value).pathname.replace(/\/+$/, '') || '/'
}

function publicLocale(doc, apos) {
  if (!doc?.aposDocId || doc.archived || doc.visibility !== 'public' || doc.navigationGroup || !contentTypes.includes(doc.type)) return null
  const locale = doc.aposLocale?.split(':')[0]
  const options = apos.i18n.locales[locale]
  return options && !options.private ? locale : null
}

function fromDoc(doc, apos, origin, canEdit = false) {
  const locale = publicLocale(doc, apos)
  if (!locale) return null
  const { prefix = '' } = apos.i18n.locales[locale]
  const href = pageTypes.includes(doc.type) ? prefix + doc.slug : doc._url
  const url = href && normalizedUrl(href, origin)
  if (!url || new URL(url).origin !== origin) return null
  return {
    id: doc.aposDocId,
    locale,
    title: doc.title ?? null,
    url,
    editorPath: canEdit ? pathFromUrl(url) : null,
  }
}

function publishedReader(apos, locale) {
  return apos.task.getReq().clone({ mode: 'published', locale, user: null, query: {}, data: {}, aposParentPageCache: {} })
}

function publicDocs(apos, reader, types) {
  return apos.doc.find(reader, {
    type: { $in: types }, visibility: 'public', navigationGroup: { $ne: true },
  }).archived(false).areas(false).relationships(false).attachments(false).project(documentFields).toArray()
}

export async function pageCatalog(apos, origin, req = null) {
  const publicLocales = apos.i18n.filterPrivateLocales({}, apos.i18n.locales)
  const locales = Object.entries(publicLocales).map(([name, options]) => ({ name, label: options.label || name }))
  const pagesByLocale = await Promise.all(locales.map(async ({ name }) => {
    const docs = await publicDocs(apos, publishedReader(apos, name), contentTypes)
    const editor = req && may(req, 'pages.edit') ? req.clone({ locale: name, mode: 'draft' }) : null
    return docs.flatMap(doc => {
      const canEdit = Boolean(editor && apos.permission.can(editor, 'edit', doc, 'draft'))
      const page = fromDoc(doc, apos, origin, canEdit)
      return page ? [{ page, from: doc.updatedAt ?? doc.createdAt }] : []
    })
  }))
  return { locales, entries: pagesByLocale.flat() }
}

function identity(page) {
  return JSON.stringify([page.id, page.locale])
}

function historyId(origin, page, timestamp) {
  return JSON.stringify([origin, page.id, page.locale, timestamp, page.url])
}

async function rememberPath(store, origin, page, from) {
  if (!from) return
  const timestamp = new Date(from).toISOString()
  const _id = historyId(origin, page, timestamp)
  await store.paths.replaceOne({ _id }, {
    _id, origin, page: { ...page, editorPath: null }, from: timestamp,
  }, { upsert: true })
}

export async function rememberPublishedPage(store, apos, origin, doc) {
  if (doc.aposMode !== 'published') return
  const locale = publicLocale(doc, apos)
  if (!locale) return
  if (doc.type === 'hkr-article') {
    const article = { ...doc, _url: undefined }
    await apos.doc.getManager(doc.type).addUrls(publishedReader(apos, locale), [article])
    doc = article
  }
  const page = fromDoc(doc, apos, origin)
  if (page) await rememberPath(store, origin, page, doc.updatedAt ?? doc.createdAt)
}

export async function rememberPreviousPage(store, apos, origin, doc) {
  if (doc.aposMode !== 'published' || !contentTypes.includes(doc.type)) return
  const previous = await apos.doc.db.findOne({ _id: doc._id }, { projection: documentFields })
  if (previous && (previous.slug !== doc.slug || previous.type !== doc.type || !publicLocale(doc, apos))) {
    await rememberPublishedPage(store, apos, origin, previous)
  }
}

export async function rememberCatalog(store, apos, origin) {
  const { entries } = await pageCatalog(apos, origin)
  for (const { page, from } of entries) await rememberPath(store, origin, page, from)
}

export async function pagesForReport(store, apos, origin, req) {
  const catalog = await pageCatalog(apos, origin, req)
  const current = new Map(catalog.entries.map(({ page }) => [identity(page), page]))
  const retained = await store.paths.find({ origin }).toArray()
  const history = new Map()
  for (const { page, from } of retained.concat(catalog.entries)) {
    const pages = history.get(page.url) ?? []
    pages.push({ page, from: from ? new Date(from) : new Date(0) })
    history.set(page.url, pages)
  }
  for (const pages of history.values()) pages.sort((left, right) => right.from - left.from)
  return {
    locales: catalog.locales,
    pageOptions: [...current.values()].sort((left, right) => (left.title ?? left.url).localeCompare(right.title ?? right.url)),
    resolve(value, date, timezone) {
      if (!value || value === '(not set)' || value === '(other)') {
        return { id: null, locale: null, title: null, url: '(not set)', editorPath: null }
      }
      const url = normalizedUrl(value, origin)
      const candidates = history.get(url) ?? []
      const dated = candidates.find(({ from }) => dateInZone(from, timezone) <= date)
      const known = dated ?? (new Set(candidates.map(({ page }) => identity(page))).size === 1 ? candidates.at(-1) : null)
      if (!known) return { id: null, locale: null, title: null, url: url ?? '(not set)', editorPath: null }
      return current.get(identity(known.page)) ?? { ...known.page, editorPath: null }
    },
    saved({ id, locale, path }) {
      return current.get(identity({ id, locale })) ?? {
        id, locale, title: null, url: normalizedUrl(path, origin) ?? '(not set)', editorPath: null,
      }
    },
  }
}

export function pageKey(page) {
  return page.id ? JSON.stringify([page.id, page.locale]) : page.url
}

export function matchesPage(page, query, origin) {
  return (!query.locale || page?.locale === query.locale) &&
    (!query.pageId || page?.id === query.pageId) &&
    (!query.pageUrl || page?.url === normalizedUrl(query.pageUrl, origin))
}
