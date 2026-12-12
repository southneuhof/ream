import * as c from '@carta/contracts'
import { ApiError } from '@carta/sdk'
import { defineResource, defineTable, type DetailProps, type FormSubmitContext } from '@southneuhof/loom'
import { z } from 'zod'
import { api, masterOptions, queryFor } from './framework/apostrophe/actions'
import { masterPermission, masterPublicationStatus } from './master-data'

const labels = {
  title: 'Title', code: 'Code', image: 'Image URL', sourcePath: 'Project URL',
  description: 'Description', location: 'Location', categoryId: 'Business category',
  categoryIds: 'Categories', publishedOn: 'Display date', excerpt: 'Excerpt',
  thumbnail: 'Cover image URL', externalUrl: 'External article URL',
  categoryTitles: 'Categories', published: 'Status', locale: 'Language', slug: 'Slug',
}

const titleField = { renderer: 'text' } as const
const descriptionField = { renderer: 'textarea' } as const
type MasterLocale = Required<c.ContentLocaleQuery>
type MasterScope = { context: MasterLocale }
type Version = Pick<c.Master, 'id' | 'locale'>
export type MasterRow = c.Master & Partial<Pick<z.output<typeof c.masterFamily>, 'variants' | 'missingLocales'>> & { missingSource?: c.Master }

function categorySource(kind: 'project-categories' | 'article-categories', scope: MasterLocale) {
  return { key: 'master-' + kind, operation: 'options', scope, load: masterOptions(kind, scope) }
}

const fields = {
  projects: {
    title: titleField, sourcePath: titleField, image: titleField, location: titleField, description: descriptionField,
    categoryId: ({ context }: MasterScope) => ({ renderer: 'select', props: { view: 'title', source: categorySource('project-categories', context) } } as const),
  },
  'project-categories': { title: titleField, code: titleField },
  articles: {
    title: titleField,
    publishedOn: { renderer: 'text', props: { placeholder: 'YYYY-MM-DD' } },
    categoryIds: ({ context }: MasterScope) => ({ renderer: 'select', props: { multi: true, view: 'title', source: categorySource('article-categories', context) } } as const),
    excerpt: descriptionField, thumbnail: titleField, externalUrl: titleField,
  },
  'article-categories': { title: titleField, description: descriptionField },
} as const

const articleInput = z.strictObject({
  ...c.masterInputs.articles.shape,
  categoryIds: z.array(z.object({ id: c.id, title: z.string() })).transform(items => items.map(item => item.id)),
}).pipe(c.masterInputs.articles)

const categoryTitles = { read: (record: c.Master) => record.categoryTitles.join(', ') }
const publicationStatus = {
  read: masterPublicationStatus,
}

const table = defineTable({
  schema: c.masterFamily,
  labels,
  columns: {
    title: { sortable: true },
    code: {},
    categoryTitles,
    location: {},
    publishedOn: {},
    locale: {},
    published: publicationStatus,
  },
})
const columnsByKind = {
  projects: ['title', 'categoryTitles', 'location'],
  'project-categories': ['title', 'code'],
  articles: ['title', 'categoryTitles', 'publishedOn'],
  'article-categories': ['title'],
} as const

function masterTable(kind: c.MasterKind) {
  const columns = Object.fromEntries([...columnsByKind[kind], 'locale', 'published'].map(key => [key, table.columns[key]] as const))
  return { ...table, columns }
}

export function masterDetail(kind: c.MasterKind, { id, locale }: Version): DetailProps<c.Master> {
  return {
    schema: c.master, labels, id: { id, locale }, resource: masters[kind].key,
    fields: {
      ...Object.fromEntries(Object.keys(fields[kind]).filter(key => !['categoryId', 'categoryIds'].includes(key)).map(key => [key, {}])),
      ...(['projects', 'articles'].includes(kind) && { categoryTitles }),
      ...(kind === 'articles' && { slug: {} }),
      published: publicationStatus,
    },
    load: ({ signal }) => api.masters.detail(kind, id, signal, { aposLocale: locale }),
  }
}

function masterResource(kind: c.MasterKind) {
  const form = {
    permission: masterPermission, labels, fields: fields[kind],
    schema: kind === 'articles' ? articleInput : c.masterInputs[kind],
    ...(kind !== 'articles' && { submitLabel: 'Save and publish' }),
  }
  return defineResource({
    key: 'master-' + kind,
    identity: ({ id, locale }: MasterRow) => ({ id, locale }),
    list: {
      ...masterTable(kind),
      permission: masterPermission, route: { name: kind },
      load: context => api.masters.families(kind, queryFor(context), context.signal),
    },
    create: {
      ...form,
      route: { name: kind + '-new' },
      submit: (input, { context }: FormSubmitContext<MasterLocale>) => api.masters.create(kind, input, context),
      defaultTo: record => kind === 'articles'
        ? { name: 'articles-detail', params: { id: record.id } }
        : { name: kind },
    },
    update: kind === 'articles' ? undefined : {
      ...form,
      visible: ({ record }) => !record?.missingSource,
      route: { name: kind + '-edit', params: ({ id }) => ({ id }) },
      load: ({ id: { id, locale }, signal }) => api.masters.detail(kind, id, signal, { aposLocale: locale }),
      submit: (input, { id: { id, locale } }) => api.masters.update(kind, id, input, { aposLocale: locale }),
    },
    actions: {
      localize: {
        permission: masterPermission,
        async run(record: Version, toLocale: string) {
          try {
            await api.masters.localize(kind, record.id, { toLocale }, { aposLocale: record.locale })
          } catch (cause) {
            if (cause instanceof ApiError && cause.code !== 'already-localized' && !cause.postWrite && cause.status < 500) throw cause
            await api.masters.detail(kind, record.id, undefined, { aposLocale: toLocale }).catch(() => { throw cause })
          }
        },
      },
    },
    delete: {
      permission: masterPermission,
      visible: ({ record }) => !record?.missingSource,
      run: record => api.masters.delete(kind, record.id, { aposLocale: record.locale }),
    },
  })
}

export const masters = {
  projects: masterResource('projects'),
  'project-categories': masterResource('project-categories'),
  articles: masterResource('articles'),
  'article-categories': masterResource('article-categories'),
}
