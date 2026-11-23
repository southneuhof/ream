import * as c from '@carta/contracts'
import { defineForm, defineResource, defineTable, type FormSubmitContext, type RecordLoadContext } from '@southneuhof/loom'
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

const pageLabels = { title: 'Title', slug: 'URL', seoDescription: 'Search description' }
const pageForm = defineForm({
  schema: c.pageCreate.extend({ slug: z.string().optional(), parentPath: z.string().optional() }),
  labels: pageLabels,
  fields: {
    title: { renderer: 'text' },
    slug: ({ context }: { context: c.ContentLocale }) => ({
      renderer: 'text',
      props: { readonly: true, disabled: true },
      behavior: {
        derived: ({ draft }: { draft: { title?: string | null; parentId?: string | null; parentPath?: string | null } }) => {
          if (draft.parentId && !draft.parentPath) return ''
          const slug = c.pagePathFromTitle(draft.title ?? '', draft.parentPath ?? undefined)
          return slug ? context.prefix + slug : ''
        },
      },
    }),
    seoDescription: { renderer: 'textarea' },
  },
  submit: ({ title, seoDescription, parentId }, { context }: FormSubmitContext<c.ContentLocale>) =>
    api.pages.create({ title, seoDescription, parentId }, { aposLocale: context.name }),
})
const pageSettingsForm = defineForm({
  schema: c.pageSettings,
  labels: pageLabels,
  fields: {
    title: { renderer: 'text' },
    slug: { renderer: 'text' },
    seoDescription: { renderer: 'textarea' },
  },
})

function loadPageSettings({ id, searchParameters, signal }: RecordLoadContext) {
  return api.pages.detail(identity(id), signal, c.contentLocaleQuery.parse(searchParameters))
}

export const pages = defineResource({
  key: 'pages',
  identity: (record: c.Page) => record.id,
  list: {
    permission: 'pages.read', route: { name: 'pages' },
    table: { ...pageTable, pagination: false, load: actions.pages },
    detailRoute: record => record.canEdit ? editorRoute(record.urlPath) : undefined,
  },
  detail: {
    permission: 'pages.edit', visible: ({ record }) => !!record?.canEdit,
    detail: ({ id }) => ({
      schema: c.page, fields: { title: {} },
      load: ({ signal }) => api.pages.detail(identity(id), signal),
    }),
  },
  create: { permission: 'pages.manage', form: pageForm },
  update: {
    permission: 'pages.manage',
    route: { name: 'page-edit', params: id => ({ id: identity(id) }) },
    load: loadPageSettings,
    form: ({ id, record }: { id: string; record: c.Page }) => ({
      ...pageSettingsForm,
      fields: {
        ...pageSettingsForm.fields,
        slug: { ...pageSettingsForm.fields.slug, props: { prefix: record.locale.prefix } },
      },
      submit: (input: c.PageInput) => api.pages.update(identity(id), input, { aposLocale: record.locale.name }),
    }),
  },
  delete: {
    permission: 'pages.manage', visible: ({ record }) => !!record?.canDelete,
    run: record => api.pages.delete(record.id, { aposLocale: record.locale.name }),
  },
})

type Account = z.output<typeof c.account>
const roleNames = c.roles.options.map(id => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) }))
const accountFields = {
  title: { renderer: 'text' },
  role: { renderer: 'select', props: { data: roleNames } },
} as const
const accountLabels = { title: 'Name', username: 'Username', role: 'Role', active: 'Active', password: 'Password' }
const accountTable = defineTable({
  schema: c.account,
  labels: { ...accountLabels, active: 'Status' },
  columns: {
    title: { sortable: true },
    username: {},
    role: { read: (record: Account) => roleNames.find(role => role.id === record.role)?.name ?? record.role },
    active: { read: (record: Account) => record.active ? 'Active' : 'Disabled' },
  },
})
const createAccountForm = defineForm({
  schema: c.accountInput,
  labels: accountLabels,
  fields: {
    title: accountFields.title,
    username: { renderer: 'text' },
    role: { ...accountFields.role, initialValue: 'viewer' },
    password: { renderer: 'password', props: { autocomplete: 'new-password' } },
  },
  submit: api.accounts.create,
})
const accountEditSchema = c.accountUpdate.extend({
  username: c.username,
  password: c.password.or(z.literal('').transform(() => undefined)).optional(),
})
const editAccountForm = defineForm({
  schema: accountEditSchema,
  labels: { ...accountLabels, password: 'New password' },
  fields: {
    title: accountFields.title,
    username: { renderer: 'text', props: { readonly: true, disabled: true } },
    role: accountFields.role,
    active: { renderer: 'switch' },
    password: { renderer: 'password', props: { autocomplete: 'new-password' } },
  },
})

export const accounts = defineResource({
  key: 'accounts',
  identity: (record: Account) => record.id,
  list: { permission: 'accounts.manage', route: { name: 'accounts' }, table: { ...accountTable, load: actions.accounts } },
  create: { permission: 'accounts.manage', route: { name: 'account-new' }, form: createAccountForm },
  update: {
    permission: 'accounts.manage',
    route: { name: 'account-edit', params: id => ({ id: identity(id) }) },
    form: ({ id }) => ({
      ...editAccountForm,
      async load({ signal }) {
        const { title, username, role, active } = await api.accounts.detail(identity(id), signal)
        return { title, username, role, active }
      },
      submit: ({ title, role, active, password }: z.output<typeof accountEditSchema>) =>
        api.accounts.update(identity(id), { title, role, active, password }),
    }),
  },
})

type Role = z.output<typeof c.role>
const rolesTable = defineTable({
  schema: c.role,
  labels: { title: 'Role', permissions: 'Permissions' },
  columns: { title: {}, permissions: { read: (record: Role) => record.permissions.join(', ') } },
})

export const roles = defineResource({
  key: 'roles',
  identity: (record: Role) => record.id,
  list: { permission: 'accounts.manage', route: { name: 'roles' }, table: { ...rolesTable, load: actions.roles, pagination: false } },
})
