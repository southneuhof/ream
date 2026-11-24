import assert from 'node:assert/strict'
import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import connect from '@apostrophecms/db-connect'
import { acquisitionReport, hkrContactLinkEvent, hkrSubmissionEvents, searchReport } from '../packages/contracts/dist/index.js'
import { dateStart } from '../apps/apostrophe/lib/analytics/dates.js'
import { analyticsSettings, googleReporting } from '../apps/apostrophe/lib/analytics/google.js'
import { acquisitionReportFor, searchReportFor } from '../apps/apostrophe/lib/analytics/reports.js'
import { rememberPreviousPage, rememberPublishedPage } from '../apps/apostrophe/lib/analytics/pages.js'
import { analyticsStore, importSource } from '../apps/apostrophe/lib/analytics/store.js'

const origin = 'https://ream.example'
const now = new Date('2026-11-16T08:00:00Z')
const imported = { startDate: '2026-11-09', endDate: '2026-11-12' }
const query = { startDate: '2026-11-11', endDate: '2026-11-12' }
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const credentials = {
  type: 'service_account',
  client_email: 'fixture@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
}

async function database(t) {
  let uri
  const postgres = process.env.CARTA_ANALYTICS_TEST_DB_URI
  if (postgres) {
    const url = new URL(postgres)
    assert(['postgres:', 'postgresql:'].includes(url.protocol) && url.pathname.length > 1)
    url.protocol = 'multipostgres:'
    url.pathname += '-analytics_' + randomUUID().replaceAll('-', '')
    uri = url.href
  } else {
    const directory = await mkdtemp(join(tmpdir(), 'ream-analytics-'))
    t.after(() => rm(directory, { recursive: true, force: true }))
    uri = new URL('sqlite://' + join(directory, 'analytics.sqlite')).href
  }
  const client = await connect(uri)
  const db = client.db()
  t.after(async () => {
    if (postgres) await db.dropDatabase()
    await client.close()
  })
  return db
}

const gaRow = (date, channel, page, count, event, project) => ({
  dimensionValues: [date.replaceAll('-', ''), channel, page, event, project]
    .filter(value => value !== undefined).map(value => ({ value })),
  metricValues: [{ value: String(count) }],
})

function googleFixture({ searchUnavailable = false, searchEmpty = false, gaDenied = false, projectFailure, firstIncompleteDate } = {}) {
  const calls = []
  const searchDateRanges = []
  async function fetcher(url, options) {
    calls.push(url)
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'fixture' })
    assert.equal(options.headers.Authorization, 'Bearer fixture')
    const body = JSON.parse(options.body)
    if (url.endsWith('/searchAnalytics/query')) {
      if (searchUnavailable) return Response.json({}, { status: 503 })
      if (body.dimensions.join(',') === 'date') {
        assert.equal(body.aggregationType, 'byProperty')
        searchDateRanges.push({ startDate: body.startDate, endDate: body.endDate })
        if (searchEmpty) return Response.json({})
        return Response.json({
          rows: [
            { keys: ['2026-11-09'], clicks: 7, impressions: 100, position: 10 },
            { keys: ['2026-11-11'], clicks: 15, impressions: 100, position: 4 },
            { keys: ['2026-11-12'], clicks: 25, impressions: 300, position: 8 },
          ].filter(row => row.keys[0] >= body.startDate && row.keys[0] <= body.endDate),
          metadata: { first_incomplete_date: firstIncompleteDate },
        })
      }
      const day = body.startDate
      assert.equal(day, body.endDate)
      if (day === '2026-11-09') return Response.json({})
      const url = origin + (day === '2026-11-11' ? '/old' : '/promotion')
      const pageClicks = day === '2026-11-11' ? 4 : 8
      const metric = { clicks: pageClicks, impressions: pageClicks * 5, position: day === '2026-11-11' ? 2 : 7 }
      const queryMetric = { clicks: 1, impressions: 4, position: 8 }
      switch (body.dimensions.join(',')) {
        case 'page':
          assert.equal(body.aggregationType, 'byPage')
          return Response.json({ rows: [
            { keys: [url], ...metric }, { keys: [origin + '/en/promotion'], ...metric },
            { keys: [origin + '/en/articles/' + (day === '2026-11-11' ? 'old-article' : 'new-article')], ...metric },
            { keys: ['https://external.example/landing'], clicks: 1, impressions: 5, position: 2 },
          ] })
        case 'query':
          assert.equal(body.aggregationType, 'byProperty')
          return Response.json({ rows: [{ keys: ['disclosed site query'], ...queryMetric }] })
        case 'page,query':
          assert.equal(body.aggregationType, 'byPage')
          return Response.json({ rows: [{ keys: [url, 'disclosed page query'], ...queryMetric }] })
        default: assert.fail('Unexpected Search Console dimensions')
      }
    }
    if (gaDenied) return Response.json({}, { status: 403 })
    if (url.endsWith(':checkCompatibility')) {
      if (projectFailure === 'unsupported') return Response.json({}, { status: 400 })
      return Response.json({ dimensionCompatibilities: [{
        dimensionMetadata: { apiName: 'customEvent:project_id' }, compatibility: 'COMPATIBLE',
      }] })
    }
    assert(url.endsWith(':runReport'))
    const { startDate, endDate } = body.dateRanges[0]
    assert.equal(body.dimensions[1].name, 'sessionDefaultChannelGroup')
    assert.equal(body.dimensions[2].name, 'landingPage')
    const metadata = { timeZone: 'Asia/Jakarta' }
    if (body.dimensions.length === 5 && projectFailure === 'unavailable') return Response.json({}, { status: 503 })
    if (startDate > '2026-11-11' || endDate < '2026-11-11') return Response.json({ metadata })
    const data = body.metrics[0].name === 'sessions'
      ? [
          gaRow('2026-11-11', 'Organic Search', '/promotion', 24),
          gaRow('2026-11-11', 'Direct', '/inquiry', 3),
          gaRow('2026-11-11', '(not set)', '(not set)', 2),
        ]
      : body.dimensions.length === 5
        ? [gaRow('2026-11-11', 'Organic Search', '/promotion', 1, hkrSubmissionEvents['project-inquiry'], 'project-a')]
        : [
            gaRow('2026-11-11', 'Organic Search', '/promotion', 1, hkrSubmissionEvents['project-inquiry']),
            gaRow('2026-11-11', 'Organic Search', '/promotion', 2, hkrContactLinkEvent),
            gaRow('2026-11-11', 'Direct', '/inquiry', 1, hkrSubmissionEvents['document-request']),
          ]
    return Response.json({ rowCount: data.length, rows: data, metadata })
  }
  return { calls, searchDateRanges, fetcher, loadCredentials: async () => credentials }
}

function page(id, locale, slug, updatedAt) {
  return {
    _id: `${id}:${locale}:published`, aposDocId: id, aposMode: 'published', aposLocale: `${locale}:published`,
    type: 'hkr-page', visibility: 'public', title: id, slug, updatedAt: new Date(updatedAt),
  }
}

function mockCms(db, docs) {
  const req = { user: { cartaRole: 'administrator' }, clone: values => ({ ...req, ...values }) }
  return {
    req,
    apos: {
      i18n: {
        defaultLocale: 'en',
        locales: { en: { label: 'Bahasa Indonesia' }, 'en-US': { label: 'English', prefix: '/en' } },
        filterPrivateLocales: (_, locales) => locales,
      },
      task: { getReq: () => req },
      permission: { can: () => true },
      doc: {
        db: db.collection('aposDocs'),
        getManager: () => ({
          addUrls: async (request, articles) => {
            for (const article of articles) article._url = '/en/articles/' + article.slug
            assert.equal(request.locale, 'en-US')
            assert.equal(request.mode, 'published')
            assert.equal(request.user, null)
          },
        }),
        find(request) {
          const cursor = {
            archived: () => cursor,
            areas: () => cursor,
            relationships: () => cursor,
            attachments: () => cursor,
            project: () => cursor,
            toArray: async () => docs.filter(doc => doc.aposLocale === request.locale + ':published'),
          }
          return cursor
        },
      },
    },
  }
}

test('imports and replaces dates, retains coverage and maps localized history', async t => {
  const db = await database(t)
  const store = await analyticsStore(db)
  const settings = analyticsSettings({
    CARTA_SITE_ORIGIN: origin,
    GOOGLE_APPLICATION_CREDENTIALS: 'fixture',
    CARTA_GA4_PROPERTY_ID: '123',
    CARTA_SEARCH_CONSOLE_PROPERTY: origin + '/',
    CARTA_GA4_PROJECT_DIMENSION: 'customEvent:project_id',
  })
  const fixture = googleFixture()
  const provider = googleReporting(settings, fixture)
  const article = {
    ...page('article', 'en-US', 'new-article', '2026-11-12T08:00:00Z'), type: 'hkr-article', _url: '/en/articles/new-article',
  }
  const { apos, req } = mockCms(db, [
    page('promotion', 'en', '/promotion', '2026-11-12T08:00:00Z'),
    page('promotion', 'en-US', '/promotion', '2026-01-01T08:00:00Z'),
    page('inquiry', 'en', '/inquiry', '2026-01-01T08:00:00Z'),
    article,
  ])
  await rememberPublishedPage(store, apos, origin, page('promotion', 'en', '/old', '2026-01-01T08:00:00Z'))
  await apos.doc.db.insertOne({
    _id: 'project-a:en:published', aposDocId: 'project-a', aposLocale: 'en:published',
    type: 'hkr-project', aposMode: 'published', visibility: 'public', title: 'Project A', sourcePath: '/old-project',
  })
  await apos.doc.db.insertOne({ ...article, slug: 'old-article', updatedAt: new Date('2026-01-01T08:00:00Z') })
  await rememberPreviousPage(store, apos, origin, article)
  await apos.doc.db.replaceOne({ _id: article._id }, article)
  await rememberPublishedPage(store, apos, origin, article)
  await store.inquiries.insertMany([
    {
      _id: 'first', createdAt: new Date('2026-11-10T17:30Z'), form: 'project-inquiry',
      page: { id: 'inquiry', locale: 'en', path: '/inquiry' }, projectId: 'project-a', email: 'personal@example.test',
    },
    { _id: 'second', createdAt: new Date('2026-11-11T05:00Z'), form: 'project-inquiry', sourcePath: '/old-project' },
    { _id: 'third', createdAt: new Date('2026-11-12T05:00Z'), form: 'document-request' },
    { _id: 'older', createdAt: new Date('2005-01-01T00:00Z'), form: 'contact' },
  ])
  const input = { store, provider, settings, apos, req, now, query }
  const pendingSearch = searchReport.parse(await searchReportFor(input))
  assert.equal(pendingSearch.source.state, 'pending')
  assert.deepEqual(pendingSearch.coverage, { current: 0, previous: 0 })
  assert.equal(fixture.calls.length, 0)
  for (const source of ['search', 'ga4']) {
    const verified = await provider.check(source, now)
    assert(['ready', 'empty'].includes(verified.state))
    assert.equal((await importSource({ ...input, source, period: imported })).state, 'ready')
    assert.equal((await importSource({ ...input, source, period: imported })).state, 'ready')
  }
  assert.equal(fixture.calls.filter(url => url.includes('oauth2')).length, 1)
  assert.equal((await store.slices.find({}).toArray()).length, 8)
  const networkCalls = fixture.calls.length
  const search = searchReport.parse(await searchReportFor(input))
  assert.deepEqual(search.coverage, { current: 2, previous: 2 })
  assert.deepEqual(search.totals.current, { clicks: 40, impressions: 400, ctr: 0.1, position: 7 })
  assert.equal(search.totals.previous.clicks, 7)
  assert.equal(search.queries[0].query, 'disclosed site query')
  assert(search.pages.some(({ page }) => page.url === 'https://external.example/landing' && page.editorPath === null))
  const local = search.pages.find(({ page }) => page.id === 'promotion' && page.locale === 'en')
  assert.equal(local.page.url, origin + '/promotion')
  assert.equal(local.page.editorPath, '/promotion')
  assert.equal(local.current.clicks, 12)
  assert.equal(local.current.position, 320 / 60)
  const english = search.pages.find(({ page }) => page.id === 'promotion' && page.locale === 'en-US')
  assert.equal(english.page.editorPath, '/en/promotion')
  const articleRow = search.pages.find(({ page }) => page.id === 'article')
  assert.equal(articleRow.page.editorPath, '/en/articles/new-article')
  assert.equal(articleRow.current.clicks, 12)
  const focused = searchReport.parse(await searchReportFor({ ...input, query: { ...query, pageId: 'promotion', locale: 'en' } }))
  assert.equal(focused.totals.current.clicks, 12)
  assert.equal(focused.queries[0].query, 'disclosed page query')
  assert.equal(focused.queries[0].current.clicks, 2)

  const acquisition = acquisitionReport.parse(await acquisitionReportFor(input))
  assert.deepEqual(acquisition.ga4Coverage, { current: 2, previous: 2 })
  assert.equal(acquisition.sources.submissions.lastSuccessAt, now.toISOString())
  assert.deepEqual(acquisition.totals.current, { sessions: 29, completions: 2, contactClicks: 2, submissions: 3 })
  assert.deepEqual(acquisition.channelOptions, [null, 'Direct', 'Organic Search'])
  assert(acquisition.landingPages.some(({ page }) => page.url === '(not set)' && page.editorPath === null))
  assert.equal(acquisition.sources.submissions.firstAvailableDate, '2005-01-01')
  assert.equal(acquisition.sources.submissions.lastAvailableDate, '2026-11-12')
  assert.equal(acquisition.daily[0].submissions, 2)
  assert.equal(acquisition.outcomes.find(row => row.form === 'project-inquiry').page.url, origin + '/promotion')
  assert.equal(acquisition.observedProjects[0].projectTitle, 'Project A')
  assert.equal(acquisition.submissions.find(row => row.page?.id === 'inquiry').project, 'project-a')
  assert.equal(acquisition.submissions.find(row => !row.page && row.form === 'project-inquiry').project, 'project-a')
  assert(!JSON.stringify(acquisition).includes('personal@example.test'))
  const filtered = acquisitionReport.parse(await acquisitionReportFor({
    ...input, query: { ...query, channel: 'Organic Search', form: 'project-inquiry' },
  }))
  assert.deepEqual(filtered.totals.current, { sessions: 24, completions: 1, contactClicks: 2, submissions: 2 })
  assert.equal(fixture.calls.length, networkCalls)

  const standard = googleReporting({ ...settings, projectDimension: undefined }, fixture)
  assert.notEqual(standard.keys.ga4, provider.keys.ga4)
  for (const projectFailure of ['unsupported', 'unavailable']) {
    const optionalFailure = googleReporting(settings, googleFixture({ projectFailure }))
    const result = await importSource({ ...input, provider: optionalFailure, source: 'ga4', period: imported })
    assert.equal(result.state, 'ready')
    assert.equal(result.projectDimension, projectFailure)
    const stillAvailable = acquisitionReport.parse(await acquisitionReportFor(input))
    assert.equal(stillAvailable.totals.current.completions, 2)
    assert.deepEqual(stillAvailable.observedProjects, acquisition.observedProjects)
  }

  const outages = googleReporting(settings, googleFixture({ searchUnavailable: true, gaDenied: true }))
  const [failedSearch, failedGa] = await Promise.all(['search', 'ga4'].map(source =>
    importSource({ ...input, provider: outages, source, period: imported, now: new Date('2026-11-17T08:00Z') })))
  assert.equal(failedSearch.state, 'unavailable')
  assert.equal(failedGa.state, 'denied')
  assert.equal(failedSearch.lastSuccessAt, now.toISOString())
  const staleSearch = searchReport.parse(await searchReportFor(input))
  assert.deepEqual(staleSearch.totals.current, search.totals.current)
  const staleAcquisition = acquisitionReport.parse(await acquisitionReportFor(input))
  assert.equal(staleAcquisition.sources.ga4.state, 'denied')
  assert.equal(staleAcquisition.totals.current.completions, 2)

  const incomplete = googleReporting(settings, googleFixture({ firstIncompleteDate: '2026-11-12' }))
  const freshDates = []
  for await (const { date } of incomplete.search(imported, now)) freshDates.push(date)
  assert.deepEqual(freshDates, ['2026-11-09', '2026-11-10', '2026-11-11'])
  await importSource({ ...input, provider: incomplete, source: 'search', period: imported })
  assert.deepEqual(searchReport.parse(await searchReportFor(input)).totals.current, search.totals.current)

  const externalSettings = { ...settings, gaOrigin: 'https://external.example' }
  const externalProvider = googleReporting(externalSettings, fixture)
  await importSource({ ...input, provider: externalProvider, source: 'ga4', period: imported })
  const external = acquisitionReport.parse(await acquisitionReportFor({
    ...input, settings: externalSettings, provider: externalProvider,
  }))
  assert.equal(external.sources.submissions.state, 'unconfigured')
  assert.equal(external.totals.current.submissions, 0)
  assert.equal(external.landingPages[0].page.url, 'https://external.example/promotion')
  assert.equal(external.landingPages[0].page.editorPath, null)
})

test('preserves reporting dates across a daylight saving boundary', () => {
  assert.equal(dateStart('2026-03-08', 'America/Los_Angeles').toISOString(), '2026-03-08T08:00:00.000Z')
  assert.equal(dateStart('2026-03-09', 'America/Los_Angeles').toISOString(), '2026-03-09T07:00:00.000Z')
})

test('refreshes previously empty Search Console history once when data starts arriving', async t => {
  const store = await analyticsStore(await database(t))
  const settings = analyticsSettings({
    CARTA_SITE_ORIGIN: origin, GOOGLE_APPLICATION_CREDENTIALS: 'fixture', CARTA_SEARCH_CONSOLE_PROPERTY: origin + '/',
  })
  const emptyFixture = googleFixture({ searchEmpty: true })
  const emptyProvider = googleReporting(settings, emptyFixture)
  const input = { store, source: 'search', now: new Date('2026-11-20T08:00:00Z') }
  const empty = await importSource({ ...input, provider: emptyProvider })
  assert.equal(empty.state, 'empty')
  assert.equal(emptyFixture.searchDateRanges.length, 1)
  const fixture = googleFixture()
  const provider = googleReporting(settings, fixture)
  const ready = await importSource({ ...input, provider })
  assert.equal(ready.state, 'ready')
  assert.equal(ready.firstAvailableDate, '2026-11-09')
  assert.equal(fixture.searchDateRanges.length, 2)
  assert.equal(fixture.searchDateRanges[1].endDate, '2026-11-10')
  await importSource({ ...input, provider })
  assert.equal(fixture.searchDateRanges.length, 3)
  assert.equal(fixture.searchDateRanges[2].startDate, '2026-11-11')
})
