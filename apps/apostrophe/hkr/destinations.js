const pageTypes = ['hkr-page', 'hkr-article-page']
const homePath = '/beranda'

export const sourcePathField = { type: 'string', label: 'Imported URL', readOnly: true }

export function localeForLanguage(apos, language) {
  const locale = Object.entries(apos.i18n.locales).find(([name, options]) =>
    (options.intlMapping || name).split('-')[0] === language)
  if (!locale) throw new Error('The HKR import needs a configured locale for ' + language)
  return locale[0]
}

export async function backfillSourcePaths(apos) {
  const source = localeForLanguage(apos, 'id')
  const docs = await apos.doc.db.find({
    type: { $in: pageTypes },
    aposLocale: { $in: [`${source}:draft`, `${source}:published`] },
    archived: { $ne: true },
  }).project({ aposDocId: 1, aposMode: 1, slug: 1, sourcePath: 1 }).toArray()
  const paths = new Map()
  for (const doc of docs) {
    if (!paths.has(doc.aposDocId) || doc.aposMode === 'published') paths.set(doc.aposDocId, doc.slug)
  }
  for (const doc of docs) {
    if (doc.sourcePath) paths.set(doc.aposDocId, doc.sourcePath)
  }
  for (const [aposDocId, sourcePath] of paths) {
    await apos.doc.db.updateMany({
      aposDocId,
      type: { $in: pageTypes },
      $or: [{ sourcePath: { $exists: false } }, { sourcePath: '' }],
    }, { $set: { sourcePath } })
  }
}

export async function loadDestinations(apos, req) {
  if (!pageTypes.includes(req.data.page?.type) && req.data.page?.slug !== '/') return
  const fallback = localeForLanguage(apos, 'id')
  const publicLocales = apos.i18n.filterPrivateLocales({}, apos.i18n.locales)
  const locales = [...new Set([req.locale, fallback])].filter(locale => Object.hasOwn(publicLocales, locale))
  const criteria = {
    visibility: 'public',
    $or: [
      { type: { $in: pageTypes }, navigationGroup: { $ne: true } },
      { type: 'hkr-article', sourceKey: { $exists: true, $ne: '' }, externalUrl: { $in: ['', null] } },
    ],
  }
  const docsByLocale = await Promise.all(locales.map(locale => {
    const reader = req.clone({ locale, mode: 'published', user: null, query: {}, data: {}, aposParentPageCache: {} })
    return apos.doc.find(reader, criteria).archived(false).areas(false).relationships(false).attachments(false)
      .project({ type: 1, slug: 1, aposDocId: 1, aposLocale: 1, sourcePath: 1, sourceKey: 1 }).toArray()
  }))

  const families = new Map()
  for (const doc of docsByLocale.flat()) {
    const locale = doc.aposLocale.split(':')[0]
    const family = families.get(doc.aposDocId) ?? { paths: new Set(), urls: new Map() }
    families.set(doc.aposDocId, family)
    const sourcePath = doc.type === 'hkr-article' && doc.sourceKey
      ? '/article/' + doc.sourceKey
      : doc.sourcePath || (locale === fallback ? doc.slug : undefined)
    if (sourcePath) family.paths.add(sourcePath)
    if (doc._url) family.urls.set(locale, doc._url)
  }

  const destinations = Object.create(null)
  let home
  for (const { paths, urls } of families.values()) {
    const own = urls.get(req.locale)
    const href = own ?? urls.get(fallback)
    if (!href) continue
    for (const path of paths) destinations[path] = href
    if (paths.has(homePath)) home = own
  }
  req.data.hkrNavigation = { destinations, home }
}
