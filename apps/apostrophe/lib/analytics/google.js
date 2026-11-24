import { hkrContactLinkEvent, hkrSubmissionEvents } from '@carta/contracts'
import { z } from 'zod'
import { googleRequest, readServiceAccount, serviceAccountToken } from './google-auth.js'
import { addDays, dateInZone, datesIn } from './dates.js'

export const searchTimezone = 'America/Los_Angeles'
export const unavailablePage = '(not set)'
const searchLimit = 25000
const gaLimit = 10000
const dimensions = ['date', 'sessionDefaultChannelGroup', 'landingPage']
const events = [...Object.values(hkrSubmissionEvents), hkrContactLinkEvent]
const number = z.number().nonnegative()
const searchRows = z.object({
  rows: z.array(z.object({
    keys: z.array(z.string()), clicks: number.int(), impressions: number.int(), position: number,
  })).default([]),
  metadata: z.object({ first_incomplete_date: z.iso.date().optional() }).default({}),
})
const gaRows = z.object({
  rows: z.array(z.object({
    dimensionValues: z.array(z.object({ value: z.string() })),
    metricValues: z.array(z.object({ value: z.string().regex(/^\d+$/) })),
  })).default([]),
  rowCount: number.int().default(0),
  metadata: z.object({
    timeZone: z.string().optional(),
    subjectToThresholding: z.boolean().optional(),
    dataLossFromOtherRow: z.boolean().optional(),
    samplingMetadatas: z.array(z.unknown()).optional(),
  }).default({}),
})
const gaReportMetadata = z.object({
  dimensionCompatibilities: z.array(z.object({
    dimensionMetadata: z.object({ apiName: z.string() }),
    compatibility: z.string(),
  })).default([]),
})

export class GoogleReportingError extends Error {
  constructor(detail, status) {
    super(detail)
    this.status = status
    this.state = [401, 403].includes(status) ? 'denied' : 'unavailable'
  }
}

export function analyticsSettings(env = process.env) {
  const origin = new URL(env.CARTA_SITE_ORIGIN || 'http://localhost:4321').origin
  const gaOrigin = new URL(env.CARTA_GA4_REPORT_ORIGIN || env.CARTA_ANALYTICS_ORIGIN || origin).origin
  const validStream = !env.CARTA_GA4_STREAM_ID || /^\d+$/.test(env.CARTA_GA4_STREAM_ID)
  return {
    credentialPath: env.GOOGLE_APPLICATION_CREDENTIALS,
    searchProperty: env.CARTA_SEARCH_CONSOLE_PROPERTY,
    gaProperty: validStream && /^\d+$/.test(env.CARTA_GA4_PROPERTY_ID ?? '') ? env.CARTA_GA4_PROPERTY_ID : undefined,
    streamId: validStream ? env.CARTA_GA4_STREAM_ID : undefined,
    projectDimension: env.CARTA_GA4_PROJECT_DIMENSION === 'customEvent:project_id' ? env.CARTA_GA4_PROJECT_DIMENSION : undefined,
    origin,
    gaOrigin,
    submissionTimezone: env.CARTA_ANALYTICS_SUBMISSIONS_TIMEZONE || 'Asia/Jakarta',
  }
}

export function googleReporting(settings, { fetcher = fetch, loadCredentials = readServiceAccount } = {}) {
  const searchUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(settings.searchProperty)}/searchAnalytics/query`
  const gaUrl = `https://analyticsdata.googleapis.com/v1beta/properties/${settings.gaProperty}`
  const keys = {
    search: settings.searchProperty ? JSON.stringify([settings.searchProperty, settings.origin]) : null,
    ga4: settings.gaProperty ? JSON.stringify([
      settings.gaProperty, settings.streamId ?? '', settings.gaOrigin,
      ...(settings.projectDimension ? [settings.projectDimension] : []),
    ]) : null,
  }
  const configured = {
    search: Boolean(settings.credentialPath && keys.search),
    ga4: Boolean(settings.credentialPath && keys.ga4),
  }
  let authorization
  let expiresAt = 0
  let refresh
  async function token() {
    if (authorization && Date.now() < expiresAt) return authorization
    if (!refresh) {
      refresh = (async () => {
        const credentials = await loadCredentials(settings.credentialPath).catch(() => null)
        const result = await serviceAccountToken(credentials, fetcher)
        if (!result.ok) throw new GoogleReportingError(result.detail, result.status)
        authorization = result.token
        expiresAt = Date.now() + 55 * 60_000
        return authorization
      })().finally(() => { refresh = undefined })
    }
    return refresh
  }

  async function request(url, body, schema) {
    const result = await googleRequest(fetcher, url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify(body),
    })
    if (!result.ok) throw new GoogleReportingError(result.detail, result.status)
    const parsed = schema.safeParse(result.body)
    if (!parsed.success) throw new GoogleReportingError('invalid Google report response')
    return parsed.data
  }

  async function searchRange(period, dims, aggregationType, dataState = 'final') {
    const rows = []
    let page
    let firstIncompleteDate
    do {
      const response = await request(searchUrl, {
        ...period,
        dimensions: dims,
        aggregationType,
        dataState,
        type: 'web',
        rowLimit: searchLimit,
        startRow: rows.length,
      }, searchRows)
      page = response.rows
      firstIncompleteDate ??= response.metadata.first_incomplete_date
      if (page.some(row => row.keys.length !== dims.length)) throw new GoogleReportingError('unexpected Search Console dimensions')
      rows.push(...page)
    } while (page.length === searchLimit && rows.length < 2 * searchLimit)
    return { rows, limited: rows.length === 2 * searchLimit, firstIncompleteDate }
  }

  function gaFilter(eventNames) {
    const expressions = []
    if (settings.streamId) expressions.push({
      filter: { fieldName: 'streamId', stringFilter: { matchType: 'EXACT', value: settings.streamId } },
    })
    if (eventNames) expressions.push({ filter: { fieldName: 'eventName', inListFilter: { values: eventNames } } })
    if (expressions.length > 1) return { andGroup: { expressions } }
    return expressions[0]
  }

  async function gaRange(period, dims, metric, eventNames) {
    const rows = []
    let timezone = 'UTC'
    let limited = false
    let rowCount
    do {
      const report = await request(`${gaUrl}:runReport`, {
        dateRanges: [period],
        dimensions: dims.map(name => ({ name })),
        metrics: [{ name: metric }],
        dimensionFilter: gaFilter(eventNames),
        orderBys: dims.map(dimensionName => ({ dimension: { dimensionName } })),
        offset: String(rows.length),
        limit: String(gaLimit),
      }, gaRows)
      const metadata = report.metadata
      timezone = metadata.timeZone ?? timezone
      try { dateInZone(new Date(), timezone) } catch { throw new GoogleReportingError('invalid GA4 reporting timezone') }
      limited ||= Boolean(metadata.subjectToThresholding || metadata.dataLossFromOtherRow || metadata.samplingMetadatas?.length)
      if (report.rows.some(row => row.dimensionValues.length !== dims.length || row.metricValues.length !== 1)) {
        throw new GoogleReportingError('unexpected GA4 report dimensions')
      }
      for (const row of report.rows) {
        const [rawDate, channel, landingPage, event, project] = row.dimensionValues.map(item => item.value)
        const date = rawDate.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3')
        const count = Number(row.metricValues[0].value)
        if (!z.iso.date().safeParse(date).success || !Number.isSafeInteger(count)) {
          throw new GoogleReportingError('invalid GA4 report row')
        }
        rows.push({ date, channel: channel && channel !== unavailablePage ? channel : null, landingPage, event, project, count })
      }
      rowCount = report.rowCount
      if (rows.length < rowCount && report.rows.length === 0) throw new GoogleReportingError('incomplete GA4 report')
    } while (rows.length < rowCount)
    return { rows, timezone, limited }
  }

  let projectCompatibility
  async function projectDimension() {
    if (!settings.projectDimension) return 'unconfigured'
    projectCompatibility ??= request(`${gaUrl}:checkCompatibility`, {
      dimensions: [...dimensions, 'eventName', settings.projectDimension].map(name => ({ name })),
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: gaFilter([hkrSubmissionEvents['project-inquiry']]),
    }, gaReportMetadata).then(result => result.dimensionCompatibilities.some(({ dimensionMetadata, compatibility }) =>
      dimensionMetadata.apiName === settings.projectDimension && compatibility === 'COMPATIBLE') ? 'compatible' : 'unsupported')
      .catch(error => {
        if (!(error instanceof GoogleReportingError)) throw error
        return error.status === 400 ? 'unsupported' : 'unavailable'
      })
    return projectCompatibility
  }

  return {
    configured,
    keys,
    checkProjectDimension: projectDimension,
    async check(source, now = new Date()) {
      if (!configured[source]) return { state: 'unconfigured', timezone: null }
      const timezone = source === 'search' ? searchTimezone : 'UTC'
      const endDate = addDays(dateInZone(now, timezone), -3)
      const period = { startDate: addDays(endDate, -6), endDate }
      if (source === 'search') {
        const { rows } = await searchRange(period, ['date'], 'byProperty')
        return { state: rows.length ? 'ready' : 'empty', timezone }
      }
      const [sessions, outcomes] = await Promise.all([
        gaRange(period, dimensions, 'sessions'),
        gaRange(period, [...dimensions, 'eventName'], 'eventCount', events),
      ])
      return {
        state: sessions.rows.length || outcomes.rows.length ? 'ready' : 'empty',
        timezone: sessions.timezone,
        projectDimension: await projectDimension(),
      }
    },
    async *search(period, now = new Date()) {
      const totals = await searchRange(period, ['date'], 'byProperty', 'all')
      const byDate = new Map(totals.rows.map(row => [row.keys[0], row]))
      const finalized = totals.firstIncompleteDate
        ? addDays(totals.firstIncompleteDate, -1)
        : addDays(dateInZone(now, searchTimezone), -3)
      const endDate = period.endDate < finalized ? period.endDate : finalized
      for (const date of datesIn({ ...period, endDate })) {
        const total = byDate.get(date)
        const day = { startDate: date, endDate: date }
        const [pages, queries, pageQueries] = total
          ? await Promise.all([
              searchRange(day, ['page'], 'byPage'),
              searchRange(day, ['query'], 'byProperty'),
              searchRange(day, ['page', 'query'], 'byPage'),
            ])
          : Array.from({ length: 3 }, () => ({ rows: [], limited: false }))
        yield {
          date,
          timezone: searchTimezone,
          hasData: Boolean(total),
          limited: pages.limited || queries.limited || pageQueries.limited,
          rows: [
            ...(total ? [{ level: 'site', ...searchMetrics(total) }] : []),
            ...pages.rows.map(row => ({ level: 'page', url: row.keys[0], ...searchMetrics(row) })),
            ...queries.rows.map(row => ({ level: 'query', query: row.keys[0], ...searchMetrics(row) })),
            ...pageQueries.rows.map(row => ({ level: 'pageQuery', url: row.keys[0], query: row.keys[1], ...searchMetrics(row) })),
          ],
        }
      }
    },
    async *ga4(period) {
      const compatibility = await projectDimension()
      const dates = datesIn(period)
      for (let index = 0; index < dates.length; index += 30) {
        const batch = dates.slice(index, index + 30)
        const range = { startDate: batch[0], endDate: batch.at(-1) }
        const [sessions, outcomes, projects] = await Promise.all([
          gaRange(range, dimensions, 'sessions'),
          gaRange(range, [...dimensions, 'eventName'], 'eventCount', events),
          compatibility === 'compatible'
            ? gaRange(range, [...dimensions, 'eventName', settings.projectDimension], 'eventCount', [hkrSubmissionEvents['project-inquiry']])
              .then(result => ({ ...result, projectDimension: 'compatible' }))
              .catch(error => {
                if (!(error instanceof GoogleReportingError)) throw error
                return { rows: [], projectDimension: error.status === 400 ? 'unsupported' : 'unavailable' }
              })
            : { rows: [], projectDimension: compatibility },
        ])
        const rowsByDate = new Map(batch.map(date => [date, []]))
        for (const [level, result] of Object.entries({ session: sessions, outcome: outcomes, project: projects })) {
          for (const { date, ...row } of result.rows) rowsByDate.get(date)?.push({ level, ...row })
        }
        for (const [date, rows] of rowsByDate) {
          yield {
            date, timezone: sessions.timezone, hasData: rows.length > 0,
            limited: Boolean(sessions.limited || outcomes.limited || projects.limited),
            projectDimension: projects.projectDimension, rows,
          }
        }
      }
    },
  }
}

function searchMetrics({ clicks, impressions, position }) {
  return { clicks, impressions, position }
}
