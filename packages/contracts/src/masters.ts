import { z } from 'zod'
import { id } from './record.js'

export const masterKinds = z.enum(['projects', 'project-categories', 'articles', 'article-categories'])

const text = (limit: number) => z.string().trim().max(limit)
const link = text(2048).refine(value => !value || /^(https?:\/\/[^/]|\/(?!\/))/i.test(value), 'Use an HTTP URL or a site path.')
export const masterFields = z.object({
  title: text(250).min(1, 'Enter a title.'),
  code: text(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and hyphens.').optional(),
  description: text(4000).optional(),
  image: link.optional(),
  sourcePath: link.optional(),
  location: text(120).optional(),
  categoryId: id.nullish(),
  categoryIds: z.array(id).max(100).refine(value => new Set(value).size === value.length, 'Select each category once.').optional(),
  publishedOn: z.iso.date().optional(),
  excerpt: text(4000).optional(),
  thumbnail: link.optional(),
  externalUrl: z.url({ protocol: /^https?$/ }).or(z.literal('')).optional(),
})

export const masterInputs = {
  projects: masterFields.pick({ title: true, description: true, image: true, sourcePath: true, location: true, categoryId: true }).strict(),
  'project-categories': masterFields.pick({ title: true, code: true }).required({ code: true }).strict(),
  articles: masterFields.pick({ title: true, publishedOn: true, categoryIds: true, excerpt: true, thumbnail: true, externalUrl: true })
    .required({ publishedOn: true, categoryIds: true })
    .refine(record => record.categoryIds.length > 0, { path: ['categoryIds'], message: 'Select at least one category.' }).strict(),
  'article-categories': masterFields.pick({ title: true, description: true }).strict(),
}
export const master = masterFields.extend({
  id,
  slug: z.string(),
  locale: z.string().min(1),
  urlPath: z.string().startsWith('/').nullable(),
  published: z.boolean(),
  modified: z.boolean(),
  categoryTitles: z.array(z.string()),
  translations: z.array(z.object({
    locale: z.string().min(1),
    status: z.enum(['missing', 'draft', 'published']),
  })).optional(),
})

export const masterLocalization = z.strictObject({ toLocale: z.string().min(1) })

export type MasterKind = z.infer<typeof masterKinds>
export type Master = z.infer<typeof master>

export const masterFamily = master.extend({
  variants: z.array(master),
  missingLocales: z.array(z.string()),
})
