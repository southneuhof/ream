import * as c from '@carta/contracts'
import { createClient } from '@carta/sdk'
import type { CollectionLoadContext, OptionLoadContext, RecordIdentity } from '@southneuhof/loom'

export const api = createClient()

export function queryFor(context: CollectionLoadContext) {
  const { page, pageSize: limit, search, sort: sort_by, order: sort } = context.query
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

export type PageRecord = c.Page & { children?: PageRecord[] }

export const actions = {
  pages: async (context: CollectionLoadContext) => {
    const { search, sort: sort_by, order: sort } = context.query
    const aposLocale = context.searchParameters?.aposLocale
    const { data } = await api.pages.tree(c.pageTreeQuery.parse({ search, sort_by, sort, aposLocale }), context.signal)
    const groups = new Map<string | null, PageRecord[]>()
    function children(id: string | null) {
      const rows = groups.get(id) ?? []
      groups.set(id, rows)
      return rows
    }
    for (const page of data) children(page.parentId).push({ ...page, children: children(page.id) })
    return { data: children(null) }
  },
  accounts: (context: CollectionLoadContext) => api.accounts.list(queryFor(context), context.signal),
  roles: (context: CollectionLoadContext) => api.roles({ search: queryFor(context).search }, context.signal),
}
