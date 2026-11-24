import * as c from '@carta/contracts'
import { defineResource, defineTable, type CollectionLoadContext, type FormDefinition, type FormSubmitContext, type RecordLoadContext } from '@southneuhof/loom'
import { z } from 'zod'
import { api, identity, masterOptions, queryFor } from './framework/apostrophe/actions'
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
const fields = {
  projects: {
    title: titleField, sourcePath: titleField, image: titleField, location: titleField, description: descriptionField,
    categoryId: ({ context }: MasterScope) => ({ renderer: 'select', props: { view: 'title', load: masterOptions('project-categories', context) } } as const),
  },
  'project-categories': { title: titleField, code: titleField },
  articles: {
    title: titleField,
    publishedOn: { renderer: 'text', props: { placeholder: 'YYYY-MM-DD' } },
    categoryIds: ({ context }: MasterScope) => ({ renderer: 'select', props: { multi: true, view: 'title', load: masterOptions('article-categories', context) } } as const),
    excerpt: descriptionField, thumbnail: titleField, externalUrl: titleField,
  },
  'article-categories': { title: titleField, description: descriptionField },
} as const

const draftSchema = c.masterFields.extend({
  categoryIds: z.array(z.object({ id: c.id, title: z.string() })).optional().transform(items => items?.map(item => item.id)),
})
type MasterDraft = z.input<typeof draftSchema>
type MasterForm = FormDefinition<MasterDraft, z.output<typeof draftSchema>, c.Master, keyof MasterDraft, MasterLocale>

function localeQuery(params: Readonly<Record<string, unknown>>) {
  return c.contentLocaleQuery.parse({ aposLocale: params.aposLocale })
}

function definedFields(input: z.output<typeof draftSchema>) {
  return {
    ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
    title: input.title,
  }
}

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

export function masterTable(kind: c.MasterKind) {
  const columns = Object.fromEntries([...columnsByKind[kind], 'locale', 'published'].map(key => [key, table.columns[key]] as const))
  return { ...table, columns }
}

function masterResource(kind: c.MasterKind) {
  const schema = draftSchema.superRefine((input, context) => {
    const result = c.masterInputs[kind].safeParse(definedFields(input))
    if (!result.success) {
      for (const issue of result.error.issues) {
        context.addIssue({ code: 'custom', path: issue.path, message: issue.message })
      }
    }
  })
  const form: MasterForm = {
    schema, labels, fields: fields[kind],
    ...(kind !== 'articles' && { submitLabel: 'Save and publish' }),
  }
  return defineResource({
    key: 'master-' + kind,
    identity: (record: c.Master) => record.id,
    list: {
      permission: masterPermission, route: { name: kind },
      table: { ...masterTable(kind), load: (context: CollectionLoadContext) =>
        api.masters.families(kind, queryFor(context), context.signal) },
    },
    detail: {
      permission: masterPermission,
      ...(kind === 'articles' && { route: { name: 'articles-detail', params: id => ({ id: identity(id) }) } }),
      detail: ({ id }) => ({
        schema: c.master, labels,
        fields: {
          ...Object.fromEntries(Object.keys(fields[kind]).filter(key => !['categoryId', 'categoryIds'].includes(key)).map(key => [key, {}])),
          ...(['projects', 'articles'].includes(kind) && { categoryTitles }),
          ...(kind === 'articles' && { slug: {} }),
          published: publicationStatus,
        },
        load: ({ signal, searchParameters }: RecordLoadContext) => api.masters.detail(kind, identity(id), signal, localeQuery(searchParameters)),
      }),
    },
    create: {
      permission: masterPermission, route: { name: kind + '-new' },
      form: { ...form, submit: (input: z.output<typeof draftSchema>, { context }: FormSubmitContext<MasterLocale>) =>
        api.masters.create(kind, definedFields(input), context) },
    },
    update: {
      permission: masterPermission,
      route: { name: kind + '-edit', params: id => ({ id: identity(id) }) },
      form: ({ id }) => ({
        ...form,
        submit: (input: z.output<typeof draftSchema>, { context }: FormSubmitContext<MasterLocale>) =>
          api.masters.update(kind, identity(id), definedFields(input), context),
        async load({ signal, searchParameters }: RecordLoadContext) {
          const record = await api.masters.detail(kind, identity(id), signal, localeQuery(searchParameters))
          const { categoryIds, ...values } = c.masterFields.parse(record)
          return {
            ...values,
            ...(categoryIds && {
              categoryIds: categoryIds.map((categoryId, index) => ({ id: categoryId, title: record.categoryTitles[index] ?? '' })),
            }),
          }
        },
      }),
    },
    delete: { permission: masterPermission, run: record => api.masters.delete(kind, record.id, { aposLocale: record.locale }) },
  })
}

export const masters = {
  projects: masterResource('projects'),
  'project-categories': masterResource('project-categories'),
  articles: masterResource('articles'),
  'article-categories': masterResource('article-categories'),
}
