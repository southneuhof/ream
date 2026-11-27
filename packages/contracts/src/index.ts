import sluggo from 'sluggo'
import { z } from 'zod'
import { id, title } from './record.js'

export const adminPath = '/admin'
export const roles = z.enum(['administrator', 'publisher', 'author', 'viewer'])
export const permission = z.enum([
  'pages.read', 'pages.manage', 'pages.edit', 'pages.publish',
  'accounts.manage', 'masters.manage',
  'analytics.search.read', 'analytics.acquisition.read',
])
export { id, title } from './record.js'
export * from './masters.js'
export * from './analytics.js'
export const username = z.string().trim().toLowerCase().regex(
  /^[a-z0-9][a-z0-9_.-]{2,39}$/,
  'Use 3–40 letters, numbers, dots, underscores, or hyphens. Start with a letter or number.',
)
export const password = z.string().min(12, 'Enter at least 12 characters.').max(128, 'Enter 128 characters or fewer.')
export const email = z.string().trim().toLowerCase().pipe(z.email().max(254))
const requiredText = (max: number) => z.string().trim().min(1).max(max)
const inquiryForm = z.enum(['contact', 'project-inquiry', 'document-request'])
export const hkrSubmissionEvents = {
  contact: 'hkr_contact_submitted',
  'project-inquiry': 'hkr_project_inquiry_submitted',
  'document-request': 'hkr_document_request_submitted',
} satisfies Record<z.infer<typeof inquiryForm>, string>
export const hkrContactLinkEvent = 'hkr_contact_link_clicked'
const inquiryPage = z.strictObject({ id, locale: z.string().min(1).max(100) })
const inquiryFields = {
  name: requiredText(120),
  email,
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{6,30}$/),
  website: z.string().max(180).optional(),
  page: inquiryPage.optional(),
}
const subject = z.string().trim().max(180)
export const hkrInquiry = z.discriminatedUnion('form', [
  z.strictObject({
    ...inquiryFields,
    form: z.literal('contact'),
    subject: subject.min(1, 'Enter a subject.'),
    message: requiredText(4000),
  }),
  z.strictObject({
    ...inquiryFields,
    form: z.literal('project-inquiry'),
    sourcePath: z.string().max(512).regex(/^\/(?!\/)[^\s?#\\]*$/).optional(),
    subject: subject.optional(),
    message: requiredText(4000),
  }),
  z.strictObject({
    ...inquiryFields,
    form: z.literal('document-request'),
    institution: requiredText(180),
    nama_dokumen: requiredText(250),
    purpose: requiredText(4000),
  }),
])
export const hkrInquiryReceipt = z.object({
  received: z.literal(true),
  submission: z.object({ id, form: inquiryForm, projectId: id.optional() }).optional(),
})
const loginPassword = z.string().min(1).max(128)
export const loginInput = z.union([
  z.strictObject({ username, password: loginPassword }),
  z.strictObject({ email, password: loginPassword }),
])
export const accountInput = z.strictObject({ username, title, password, role: roles })
export const accountUpdate = z.strictObject({ title, role: roles, active: z.boolean(), password: password.optional() })
export const account = z.object({ id, username, title, role: roles, active: z.boolean() })
export const wispOrigin = z.url({ protocol: /^https$/ }).pipe(z.transform((value, context) => {
  const url = new URL(value)
  if (url.username || url.password) {
    context.addIssue({ code: 'custom', message: 'Use an HTTPS origin without credentials.' })
    return z.NEVER
  }
  return url.origin
}))
export const wispSession = z.object({ token: z.string().min(1), accountId: z.string().min(1) })
export const session = z.object({
  account: account.nullable(),
  permissions: z.array(permission),
  wispUrl: wispOrigin.optional(),
})
export const role = z.object({ id: roles, title, permissions: z.array(permission) })
export const problem = z.object({
  error: z.string(),
  message: z.string(),
  issues: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() })).optional(),
})
export const collectionQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).default(''),
  sort_by: z.literal('title').default('title'),
  sort: z.enum(['asc', 'desc']).default('asc'),
})
export const roleQuery = collectionQuery.pick({ search: true })
const localeName = z.string().regex(/^[a-zA-Z][^:]*$/)
export const contentLocaleQuery = z.strictObject({ aposLocale: localeName.optional() })
export const contentListQuery = collectionQuery.extend(contentLocaleQuery.shape)
export const pageTreeQuery = collectionQuery.pick({ search: true, sort: true }).extend({
  ...contentLocaleQuery.shape,
  sort_by: z.literal('title').optional(),
})
const contentLocale = z.object({
  name: localeName,
  label: z.string().min(1),
  prefix: z.string(),
})
export const contentLocales = z.object({ defaultLocale: localeName, locales: z.array(contentLocale) })
export function collection<T extends z.ZodType>(row: T) {
  return z.object({
    data: z.array(row),
    meta: z.object({
      total: z.number().int().nonnegative(),
      totalPage: z.number().int().nonnegative(),
      page: z.number().int().positive(),
      pageSize: z.number().int().positive(),
    }),
  })
}

export const page = z.object({
  locale: contentLocale,
  id,
  title: z.string(),
  slug: z.string().startsWith('/'),
  urlPath: z.string().startsWith('/'),
  published: z.boolean(),
  modified: z.boolean(),
  seoDescription: z.string(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
})
export const deletion = z.object({ deleted: z.literal(true) })
export const pageTreeRow = page.extend({ parentId: id.nullable() })
export const pageTree = z.object({ data: z.array(pageTreeRow) })
const pageFields = z.strictObject({
  title,
  seoDescription: z.string().trim().max(160).default(''),
})
export const pageCreate = pageFields.extend({ parentId: id.optional() })
export const pageSettings = pageFields.extend({
  slug: z.string().trim().refine(
    path => path === '/' || (path.startsWith('/') && !path.includes('//') && !path.endsWith('/') && sluggo(path, { allow: '/' }) === path),
    'Use lowercase URL segments, starting with a slash.',
  ),
})

export function pagePathFromTitle(title: string, parentPath = '/') {
  return title.trim() ? parentPath.replace(/\/$/, '') + '/' + sluggo(title) : ''
}

export const attachment = z.object({
  _id: id,
  _url: z.string().min(1).optional(),
  _urls: z.object({ original: z.string().min(1).optional(), 'one-half': z.string().optional() }).optional(),
  title: z.string().optional(),
  name: z.string().optional(),
  extension: z.string().optional(),
})

export type Role = z.infer<typeof roles>
export type Permission = z.infer<typeof permission>
export type Session = z.infer<typeof session>
export type ContentLocale = z.infer<typeof contentLocale>
export type ContentLocaleQuery = z.input<typeof contentLocaleQuery>
export type PageInput = z.input<typeof pageSettings>
export type Page = z.infer<typeof page>
export type PageTreeRow = z.infer<typeof pageTreeRow>
