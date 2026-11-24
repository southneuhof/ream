import { z } from 'zod'
import { id } from './record.js'

const date = z.iso.date()
const count = z.number().int().nonnegative()
const form = z.enum(['contact', 'project-inquiry', 'document-request'])
const locale = z.string().max(60).regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/)
const pageUrl = z.union([z.url({ protocol: /^https?$/ }), z.string().regex(/^\/(?!\/)[^?#\\]*$/)])
const pageFilters = {
  startDate: date.optional(),
  endDate: date.optional(),
  locale: locale.optional(),
  pageId: id.optional(),
  pageUrl: pageUrl.optional(),
}

function validateFilters(query: z.output<z.ZodObject<typeof pageFilters>>, ctx: z.RefinementCtx) {
  const { startDate, endDate, pageId, pageUrl } = query
  if (startDate !== undefined || endDate !== undefined) {
    if (!startDate || !endDate || startDate < '0002-01-01' || endDate > '9999-12-30' || startDate > endDate ||
      Date.parse(endDate) - Date.parse(startDate) > 365 * 86_400_000) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Choose a date range of 1 to 366 days.' })
    }
  }
  if (pageId && pageUrl) ctx.addIssue({ code: 'custom', path: ['pageUrl'], message: 'Choose one page.' })
}

export const searchReportQuery = z.strictObject(pageFilters).superRefine(validateFilters)
export const acquisitionReportQuery = z.strictObject({
  ...pageFilters,
  channel: z.string().trim().min(1).max(120).optional(),
  form: form.optional(),
}).superRefine(validateFilters)

export const analyticsPage = z.object({
  id: id.nullable(),
  locale: locale.nullable(),
  title: z.string().nullable(),
  url: z.union([pageUrl, z.literal('(not set)')]),
  editorPath: z.string().regex(/^\/(?!\/)[^?#\\]*$/).nullable(),
})

export const analyticsSourceStatus = z.object({
  state: z.enum(['unconfigured', 'pending', 'empty', 'ready', 'denied', 'unavailable']),
  timezone: z.string().nullable(),
  lastAttemptAt: z.iso.datetime().nullable(),
  lastSuccessAt: z.iso.datetime().nullable(),
  firstAvailableDate: date.nullable(),
  lastAvailableDate: date.nullable(),
  limited: z.boolean(),
  projectDimension: z.enum(['unconfigured', 'compatible', 'unsupported', 'unavailable']).optional(),
})

const period = z.object({ startDate: date, endDate: date })
const dimensions = {
  period,
  comparisonPeriod: period,
  locales: z.array(z.object({ name: locale, label: z.string() })),
  pageOptions: z.array(analyticsPage),
}
const comparison = <T extends z.ZodType>(metric: T) => z.object({ current: metric, previous: metric })

export const searchMetrics = z.object({
  clicks: count,
  impressions: count,
  ctr: z.number().nonnegative().nullable(),
  position: z.number().nonnegative().nullable(),
})

export const searchReport = z.object({
  ...dimensions,
  source: analyticsSourceStatus,
  coverage: comparison(count),
  totals: comparison(searchMetrics),
  pages: z.array(comparison(searchMetrics).extend({ page: analyticsPage })),
  queries: z.array(comparison(searchMetrics).extend({ query: z.string() })),
  daily: z.array(searchMetrics.extend({ date, imported: z.boolean() })),
})

export const acquisitionMetrics = z.object({ sessions: count, completions: count, contactClicks: count, submissions: count })

export const acquisitionReport = z.object({
  ...dimensions,
  sources: z.object({ ga4: analyticsSourceStatus, submissions: analyticsSourceStatus }),
  ga4Coverage: comparison(count),
  totals: comparison(acquisitionMetrics),
  channelOptions: z.array(z.string().nullable()),
  channels: z.array(comparison(acquisitionMetrics).extend({ channel: z.string().nullable() })),
  landingPages: z.array(comparison(acquisitionMetrics).extend({ page: analyticsPage })),
  outcomes: z.array(z.object({ form, channel: z.string().nullable(), page: analyticsPage, count })),
  submissions: z.array(z.object({
    form, page: analyticsPage.nullable(), project: z.string().nullable(), projectTitle: z.string().nullable(), count,
  })),
  observedProjects: z.array(z.object({
    project: z.string(), projectTitle: z.string().nullable(), channel: z.string().nullable(), page: analyticsPage, count,
  })),
  daily: z.array(acquisitionMetrics.extend({ date, ga4Imported: z.boolean() })),
})

export type AnalyticsPage = z.output<typeof analyticsPage>
export type AnalyticsSourceStatus = z.output<typeof analyticsSourceStatus>
export type SearchMetrics = z.output<typeof searchMetrics>
export type AcquisitionMetrics = z.output<typeof acquisitionMetrics>
export type SearchReportQuery = z.input<typeof searchReportQuery>
export type AcquisitionReportQuery = z.input<typeof acquisitionReportQuery>
export type SearchReport = z.output<typeof searchReport>
export type AcquisitionReport = z.output<typeof acquisitionReport>
