import * as c from '@carta/contracts'
import { defineResource, defineTable, type RecordLoadContext } from '@southneuhof/loom'
import { z } from 'zod'
import { editorRoute } from './editor'
import { actions, api, identity } from './framework/apostrophe/actions'

export const pageTable = defineTable({
  schema: c.pageTreeRow,
  labels: { title: 'Title', slug: 'URL', published: 'Status' },
  columns: {
    title: { sortable: true },
    slug: { read: (record: c.Page) => record.urlPath },
    published: { read: (record: c.Page) => record.published ? (record.modified ? 'Changes pending' : 'Published') : 'Draft' },
  },
})

export const pageLabels = { title: 'Title', slug: 'URL', seoDescription: 'Search description' }

function loadPageSettings({ id, searchParameters, signal }: RecordLoadContext) {
  return api.pages.detail(identity(id), signal, c.contentLocaleQuery.parse(searchParameters ?? {}))
}

export type PageRecord = c.Page & { parentId?: string | null }

export const pages = defineResource({
  key: 'pages',
  identity: (record: PageRecord) => record.id,
  list: {
    ...pageTable,
    permission: 'pages.read', route: { name: 'pages' },
    pagination: false, load: actions.pages,
    detailRoute: record => record.canEdit ? editorRoute(record.urlPath) : undefined,
  },
  detail: {
    permission: 'pages.edit', visible: ({ record }) => !!record?.canEdit,
    fields: ['title'], load: loadPageSettings,
  },
  update: {
    permission: 'pages.manage',
    route: { name: 'page-edit', params: id => ({ id }) },
    load: loadPageSettings,
    schema: c.pageSettings,
    labels: pageLabels,
    fields: {
      title: { renderer: 'text' },
      slug: ({ context }: { context: c.ContentLocale }) => ({ renderer: 'text', props: { prefix: context.prefix } }),
      seoDescription: { renderer: 'textarea' },
    },
    toDraft: ({ title, slug, seoDescription }) => ({ title, slug, seoDescription }),
    submit: (input, { id, original }) => api.pages.update(id, input, { aposLocale: original.locale.name }),
  },
  delete: {
    permission: 'pages.manage', visible: ({ record }) => !!record?.canDelete,
    run: record => api.pages.delete(record.id, { aposLocale: record.locale.name }),
  },
  actions: {
    createPage: {
      permission: 'pages.manage',
      run: (input: z.input<typeof c.pageCreate>, locale: string) => api.pages.create(input, { aposLocale: locale }),
    },
  },
})

type Account = z.output<typeof c.account>
const roleNames = c.roles.options.map(id => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }))
const accountEditSchema = c.accountUpdate.extend({
  username: c.username,
  password: c.password.or(z.literal('').transform(() => undefined)).optional(),
})

export const accounts = defineResource({
  key: 'accounts',
  identity: (record: Account) => record.id,
  fields: {
    title: { label: 'Name', input: { renderer: 'text' } },
    username: { label: 'Username', input: { renderer: 'text' } },
    role: { label: 'Role', input: { renderer: 'select', props: { data: roleNames } } },
    active: { label: 'Active', input: { renderer: 'switch' } },
    password: { label: 'Password', input: { renderer: 'password', props: { autocomplete: 'new-password' } } },
  },
  list: {
    permission: 'accounts.manage', route: { name: 'accounts' }, load: actions.accounts,
    schema: c.account,
    columns: {
      title: { sortable: true },
      username: {},
      role: { read: (record: Account) => roleNames.find(role => role.id === record.role)?.name ?? record.role },
      active: { label: 'Status', renderer: 'accountStatus' },
    },
  },
  create: {
    permission: 'accounts.manage', route: { name: 'account-new' },
    schema: c.accountInput,
    fields: ['title', 'username', 'role', 'password'],
    initialData: { role: 'viewer' },
    submit: api.accounts.create,
  },
  update: {
    permission: 'accounts.manage',
    route: { name: 'account-edit', params: id => ({ id }) },
    schema: accountEditSchema,
    labels: { password: 'New password' },
    fields: {
      title: {},
      username: { props: { readonly: true, disabled: true } },
      role: {},
      active: {},
      password: {},
    },
    load: ({ id, signal }) => api.accounts.detail(id, signal),
    toDraft: ({ title, username, role, active }) => ({ title, username, role, active }),
    submit: ({ title, role, active, password }, { id }) =>
      api.accounts.update(id, { title, role, active, password }),
  },
})

type Role = z.output<typeof c.role>
export const roles = defineResource({
  key: 'roles',
  identity: (record: Role) => record.id,
  list: {
    permission: 'accounts.manage', route: { name: 'roles' }, load: actions.roles, pagination: false,
    schema: c.role,
    labels: { title: 'Role', permissions: 'Permissions' },
    columns: { title: {}, permissions: { read: (record: Role) => record.permissions.join(', ') } },
  },
})
