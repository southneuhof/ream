import { hkrContactLinkEvent, hkrSubmissionEvents } from '@carta/contracts'
import { RequestError } from '../http.js'
import { addDays, dateInZone, dateStart, datesIn, reportPeriods } from './dates.js'
import { searchTimezone } from './google.js'
import { matchesPage, normalizedUrl, pageKey, pagesForReport } from './pages.js'
import { readSlices, sourceStatus, storedSourceStatus } from './store.js'

const outcomeForms = new Map(Object.entries(hkrSubmissionEvents).map(([form, event]) => [event, form]))
const fields = ['sessions', 'completions', 'contactClicks', 'submissions']
const searchCounts = () => ({ clicks: 0, impressions: 0, positionWeight: 0 })
const acquisitionCounts = () => ({ sessions: 0, completions: 0, contactClicks: 0, submissions: 0 })

function searchMetrics({ clicks, impressions, positionWeight }) {
  return {
    clicks, impressions,
    ctr: impressions ? clicks / impressions : null,
    position: impressions ? positionWeight / impressions : null,
  }
}

function addSearch(total, { clicks, impressions, position }) {
  total.clicks += clicks
  total.impressions += impressions
  total.positionWeight += position * impressions
}

function addAcquisition(total, values) {
  for (const metric of fields) total[metric] += values[metric]
}

function group(groups, key, initial) {
  if (!groups.has(key)) groups.set(key, initial())
  return groups.get(key)
}

function compareRows(current, previous, key, convert = value => value) {
  return [...new Set([...current.keys(), ...previous.keys()])].map(id => {
    const row = current.get(id) ?? previous.get(id)
    return {
      [key]: row[key],
      current: convert(current.get(id)?.metrics),
      previous: convert(previous.get(id)?.metrics),
    }
  })
}

function hasPageFilter(query) {
  return Boolean(query.pageId || query.pageUrl || query.locale)
}

async function catalogFor(store, apo, origin, req, query) {
  const pages = await pagesForReport(store, apo, origin, req)
  if (query.locale && !pages.locales.some(locale => locale.name === query.locale)) {
    throw new RequestError(400, 'invalid-locale', 'Choose a configured content language.')
  }
  return pages
}

function resolveInSlice(pages, date, timezone) {
  const cache = new Map()
  return url => group(cache, url, () => pages.resolve(url, date, timezone))
}

async function searchPeriod(store, sourceKey, interval, query, pages, origin) {
  const byPage = new Map()
  const byQuery = new Map()
  const days = new Map()
  const total = searchCounts()
  const filtered = hasPageFilter(query)
  for await (const { date, rows } of readSlices(store, sourceKey, interval)) {
    const day = searchCounts()
    const resolve = resolveInSlice(pages, date, searchTimezone)
    for (const row of rows) {
      const page = row.url ? resolve(row.url) : null
      if (page && !matchesPage(page, query, origin)) continue
      if (row.level === (filtered ? 'page' : 'site')) {
        addSearch(total, row)
        addSearch(day, row)
      }
      if (row.level === 'page') {
        const entry = group(byPage, pageKey(page), () => ({ page, metrics: searchCounts() }))
        addSearch(entry.metrics, row)
      }
      if (row.level === (filtered ? 'pageQuery' : 'query')) {
        const entry = group(byQuery, row.query, () => ({ query: row.query, metrics: searchCounts() }))
        addSearch(entry.metrics, row)
      }
    }
    days.set(date, day)
  }
  return { total, byPage, byQuery, days }
}

export async function searchReportFor({ store, provider, settings, apos, req, query, now = new Date() }) {
  const sourceKey = provider.keys.search
  const [source, pages] = await Promise.all([
    storedSourceStatus(store, sourceKey, provider.configured.search, searchTimezone),
    catalogFor(store, apos, settings.origin, req, query),
  ])
  const { period, comparisonPeriod } = reportPeriods(query, now, searchTimezone, 3)
  const [current, previous] = await Promise.all([period, comparisonPeriod].map(interval =>
    searchPeriod(store, sourceKey, interval, query, pages, settings.origin)))
  const convert = value => searchMetrics(value ?? searchCounts())
  return {
    period, comparisonPeriod, source,
    locales: pages.locales, pageOptions: pages.pageOptions,
    coverage: { current: current.days.size, previous: previous.days.size },
    totals: { current: convert(current.total), previous: convert(previous.total) },
    pages: compareRows(current.byPage, previous.byPage, 'page', convert)
      .sort((a, b) => b.current.clicks - a.current.clicks || b.previous.clicks - a.previous.clicks),
    queries: compareRows(current.byQuery, previous.byQuery, 'query', convert)
      .sort((a, b) => b.current.clicks - a.current.clicks || b.previous.clicks - a.previous.clicks),
    daily: datesIn(period).map(date => ({ date, imported: current.days.has(date), ...convert(current.days.get(date)) })),
  }
}

function acquisitionPeriod(interval) {
  return {
    total: acquisitionCounts(),
    byChannel: new Map(), byPage: new Map(), outcomes: new Map(), projects: new Map(), submissions: new Map(),
    days: new Map(datesIn(interval).map(date => [date, { date, ga4Imported: false, ...acquisitionCounts() }])),
    importedDays: 0,
  }
}

function addEvent(target, row, page, form, projects) {
  const { channel, count } = row
  if (row.level === 'project') {
    if (!row.project || !/^[a-zA-Z0-9_-]{1,150}$/.test(row.project)) return
    const project = row.project
    group(target.projects, JSON.stringify([project, channel, pageKey(page)]), () => ({
      project, projectTitle: projects.titles.get(project) ?? null, page, channel, count: 0,
    })).count += count
  }
  if (row.level === 'outcome' && form) {
    group(target.outcomes, JSON.stringify([form, channel, pageKey(page)]), () => ({
      form, page, channel, count: 0,
    })).count += count
  }
}

async function addGa4({ store, sourceKey, period, pages, origin, query, target, channels, projects }) {
  for await (const { date, timezone, rows } of readSlices(store, sourceKey, period)) {
    const day = target.days.get(date)
    day.ga4Imported = true
    target.importedDays++
    const resolve = resolveInSlice(pages, date, timezone)
    for (const row of rows) {
      const url = row.landingPage?.startsWith('/') ? normalizedUrl(row.landingPage, origin) : row.landingPage
      const page = resolve(url)
      if (!matchesPage(page, query, origin)) continue
      const channel = row.channel
      channels.add(channel)
      if (query.channel && channel !== (query.channel === '(not set)' ? null : query.channel)) continue
      const form = outcomeForms.get(row.event)
      if (form && query.form && form !== query.form) continue
      addEvent(target, row, page, form, projects)
      if (row.level === 'project') continue
      const values = {
        sessions: row.level === 'session' ? row.count : 0,
        completions: form ? row.count : 0,
        contactClicks: row.event === hkrContactLinkEvent ? row.count : 0,
        submissions: 0,
      }
      addAcquisition(day, values)
      addAcquisition(target.total, values)
      addAcquisition(group(target.byChannel, channel, () => ({ channel, metrics: acquisitionCounts() })).metrics, values)
      addAcquisition(group(target.byPage, pageKey(page), () => ({ page, metrics: acquisitionCounts() })).metrics, values)
    }
  }
}

async function publicProjects(apos, origin) {
  const docs = await apos.doc.db.find({
    type: 'hkr-project', aposMode: 'published', visibility: 'public', archived: { $ne: true },
  }).project({ aposDocId: 1, aposLocale: 1, title: 1, sourcePath: 1 }).toArray()
  const defaultLocale = apos.i18n.defaultLocale + ':published'
  docs.sort((left, right) => Number(left.aposLocale === defaultLocale) - Number(right.aposLocale === defaultLocale))
  return {
    titles: new Map(docs.map(doc => [doc.aposDocId, doc.title])),
    idsByUrl: new Map(docs.filter(doc => doc.sourcePath).map(doc => [
      normalizedUrl(doc.sourcePath, origin), doc.aposDocId,
    ])),
  }
}

async function readSubmissions(collection, interval, timezone) {
  const range = {
    $gte: dateStart(interval.startDate, timezone),
    $lt: dateStart(addDays(interval.endDate, 1), timezone),
  }
  return collection.find({ createdAt: range }).project({
    createdAt: 1, attributionVersion: 1, form: 1, page: 1, sourcePath: 1, projectId: 1, _id: 0,
  }).toArray()
}

async function addSubmissions({ store, period, timezone, pages, origin, query, target, projects }) {
  const records = await readSubmissions(store.inquiries, period, timezone)
  for (const record of records) {
    const { form } = record
    if (!Object.hasOwn(hkrSubmissionEvents, form) || (query.form && form !== query.form)) continue
    const date = dateInZone(record.createdAt, timezone)
    const page = record.page ? pages.saved(record.page) : null
    if (!matchesPage(page, query, origin)) continue
    const legacyProject = record.attributionVersion === undefined && record.sourcePath
      ? projects.idsByUrl.get(normalizedUrl(record.sourcePath, origin)) : null
    const project = form === 'project-inquiry'
      ? record.projectId ?? legacyProject ?? null
      : null
    const pageId = page && pageKey(page)
    group(target.submissions, JSON.stringify([form, pageId, project]), () => ({
      form, project, projectTitle: projects.titles.get(project) ?? null, page, count: 0,
    })).count++
    target.days.get(date).submissions++
    target.total.submissions++
  }
}

async function submissionsStatus(store, timezone, now) {
  const criteria = { createdAt: { $gte: new Date('1970-01-01') } }
  const bounds = await Promise.all([1, -1].map(order =>
    store.inquiries.find(criteria).sort({ createdAt: order }).project({ createdAt: 1, _id: 0 }).limit(1).toArray()))
  return sourceStatus({
    state: bounds[0].length ? 'ready' : 'empty',
    lastAttemptAt: now.toISOString(), lastSuccessAt: now.toISOString(),
    timezone,
    firstAvailableDate: bounds[0].length ? dateInZone(bounds[0][0].createdAt, timezone) : null,
    lastAvailableDate: bounds[1].length ? dateInZone(bounds[1][0].createdAt, timezone) : null,
  })
}

export async function acquisitionReportFor({ store, provider, settings, apos, req, query, now = new Date() }) {
  const sourceKey = provider.keys.ga4
  const local = settings.gaOrigin === settings.origin
  const submissionTimezone = settings.submissionTimezone
  const [ga4, submissions, pages, projects] = await Promise.all([
    storedSourceStatus(store, sourceKey, provider.configured.ga4),
    local ? submissionsStatus(store, submissionTimezone, now) : sourceStatus(),
    catalogFor(store, apos, settings.origin, req, query),
    local ? publicProjects(apos, settings.origin) : { titles: new Map(), idsByUrl: new Map() },
  ])
  const timezone = ga4.timezone ?? submissionTimezone
  const { period, comparisonPeriod } = reportPeriods(query, now, timezone)
  const channels = new Set()
  const [current, previous] = await Promise.all([period, comparisonPeriod].map(async interval => {
    const target = acquisitionPeriod(interval)
    await Promise.all([
      addGa4({ store, sourceKey, period: interval, pages, origin: settings.gaOrigin, query, target, channels, projects }),
      local && addSubmissions({ store, period: interval, timezone: submissionTimezone, pages, origin: settings.origin, query, target, projects }),
    ])
    return target
  }))
  const convert = value => value ?? acquisitionCounts()
  const byCount = (first, second) => second.count - first.count
  return {
    period, comparisonPeriod,
    sources: { ga4, submissions },
    locales: pages.locales, pageOptions: local ? pages.pageOptions : [],
    ga4Coverage: { current: current.importedDays, previous: previous.importedDays },
    totals: { current: current.total, previous: previous.total },
    channelOptions: [...channels].sort((left, right) => (left ?? '').localeCompare(right ?? '')),
    channels: compareRows(current.byChannel, previous.byChannel, 'channel', convert)
      .sort((a, b) => b.current.sessions - a.current.sessions || b.previous.sessions - a.previous.sessions),
    landingPages: compareRows(current.byPage, previous.byPage, 'page', convert)
      .sort((a, b) => b.current.sessions - a.current.sessions || b.previous.sessions - a.previous.sessions),
    outcomes: [...current.outcomes.values()].sort(byCount),
    observedProjects: [...current.projects.values()].sort(byCount),
    submissions: [...current.submissions.values()].sort(byCount),
    daily: [...current.days.values()],
  }
}
