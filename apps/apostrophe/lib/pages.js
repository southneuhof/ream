import { pagePathFromTitle } from '@carta/contracts'
import { notFound, RequestError } from './http.js'
import { pageTypes, reservedSlugs } from './policy.js'

export function isReservedPageSlug(apos, req, slug) {
  const firstPath = '/' + slug.split('/')[1]
  return reservedSlugs.has(firstPath) || (!apos.i18n.locales[req.locale].prefix &&
    Object.values(apos.i18n.locales).some(({ prefix }) => prefix === firstPath))
}

export async function findPage(apos, req, id) {
  const doc = await apos.doc.find(req, { aposDocId: id, type: { $in: pageTypes } }).archived(false).toObject()
  if (!doc) throw notFound()
  return doc
}

export async function createPage(apos, draft, { parentId, type, ...input }) {
  return apos.page.withLock(draft, async () => {
    const parent = parentId === undefined ? undefined : await findPage(apos, draft, parentId)
    const slug = pagePathFromTitle(input.title, parent?.slug)
    if (isReservedPageSlug(apos, draft, slug)) {
      throw new RequestError(400, 'reserved-slug', 'Choose a different title.', [
        { path: ['title'], message: 'This title generates a reserved URL.' },
      ])
    }
    draft.body = {
      ...input,
      slug,
      type: type ?? (parent?.type === 'hkr-page' ? 'hkr-page' : 'standard-page'),
      ...(parent ? { _targetId: parent._id, _position: 'lastChild' } : {}),
    }
    return apos.page.restApiRoutes.post(draft)
  })
}

export function requireMovablePage(page) {
  if (page.parkedId || page.slug === '/') {
    throw new RequestError(409, 'protected-page', 'This page cannot be moved or archived.')
  }
}
