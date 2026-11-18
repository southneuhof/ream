import * as c from '@carta/contracts'
import { createClient } from '@carta/sdk'
import type { CollectionLoadContext, OptionLoadContext, RecordIdentity } from '@southneuhof/loom'

export const api = createClient()

export function queryFor(context: CollectionLoadContext) {
  const { page, limit, search, sort_by, sort } = { ...context.searchParameters, ...context.query }
  return c.collectionQuery.parse({ page, limit, search, sort_by, sort })
}

export function masterOptions(kind: 'project-categories' | 'article-categories', locale: c.ContentLocaleQuery) {
  return async ({ signal }: OptionLoadContext) => {
    const categories: c.Master[] = []
    let totalPages = 1
    for (let page = 1; page <= totalPages; page++) {
      const { data, meta } = await api.masters.list(kind, { ...locale, page, limit: 100 }, signal)
      categories.push(...data)
      totalPages = meta.totalPage
    }
    return categories
  }
}

export function identity(value?: RecordIdentity) {
  const scalar = typeof value === 'object' ? value.id : value
  return c.id.parse(typeof scalar === 'number' ? String(scalar) : scalar)
}

export const actions = {
  pages: (context: CollectionLoadContext) => {
    const { search, sort_by, sort } = { ...context.searchParameters, ...context.query }
    const { aposLocale } = context.searchParameters
    return api.pages.tree(c.pageTreeQuery.parse({ search, sort_by, sort, aposLocale }), context.signal)
  },
  accounts: (context: CollectionLoadContext) => api.accounts.list(queryFor(context), context.signal),
  roles: (context: CollectionLoadContext) => api.roles({ search: queryFor(context).search }, context.signal),
}

export function editUrl(urlPath: string) {
  const url = new URL(import.meta.env.CARTA_SITE_ORIGIN)
  url.pathname = urlPath
  url.searchParams.set('aposMode', 'draft')
  url.searchParams.set('cartaEdit', '1')
  return url.href
}
