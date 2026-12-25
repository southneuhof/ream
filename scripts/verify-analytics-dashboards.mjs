import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const origin = new URL(process.argv[2] ?? 'http://localhost:4321')
assert(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname), 'Use a local Ream site.')
const output = await mkdtemp(join(tmpdir(), 'ream-analytics-dashboards-'))
const browser = await chromium.launch()

const period = { startDate: '2026-11-19', endDate: '2026-11-20' }
const comparisonPeriod = { startDate: '2026-11-17', endDate: '2026-11-18' }
const locales = [{ name: 'en', label: 'Indonesian', prefix: '' }, { name: 'en-US', label: 'English', prefix: '/en' }]
const promo = { id: 'promo', locale: 'en', title: 'Promotion', url: '/promotion', editorPath: '/promotion-current' }
const projectPage = { id: 'project', locale: 'en', title: 'Housing', url: '/housing', editorPath: '/housing' }
const projectEnglish = { ...projectPage, locale: 'en-US', url: '/en/housing', editorPath: '/en/housing' }
const unmatched = { id: null, locale: null, title: null, url: 'https://example.test/old', editorPath: null }
const unknown = { ...unmatched, url: '(not set)' }
const dimensions = { period, comparisonPeriod, locales, pageOptions: [promo, projectPage, projectEnglish] }
const source = {
  state: 'ready', timezone: 'America/Los_Angeles', limited: false,
  lastAttemptAt: '2026-11-21T07:00:00.000Z', lastSuccessAt: '2026-11-21T07:00:00.000Z',
  firstAvailableDate: comparisonPeriod.startDate, lastAvailableDate: period.endDate,
}
const emptySource = {
  state: 'unconfigured', timezone: null, limited: false,
  lastAttemptAt: null, lastSuccessAt: null, firstAvailableDate: null, lastAvailableDate: null,
}
const searchMetrics = clicks => ({ clicks, impressions: clicks * 5, ctr: clicks ? 0.2 : null, position: clicks ? 3.4 : null })
const traffic = (sessions, completions, contactClicks, submissions = 0) => ({ sessions, completions, contactClicks, submissions })
const comparison = (current, previous) => ({ current, previous })

function searchReport(query) {
  const rows = [[promo, 10, 2], [projectPage, 3, 4], [unmatched, 1, 2], [projectEnglish, 2, 1]]
  const pages = rows.filter(([page]) => (!query.has('pageId') || query.get('pageId') === page.id)
    && (!query.has('pageUrl') || query.get('pageUrl') === page.url)
    && (!query.has('locale') || query.get('locale') === page.locale)).map(([page, current, previous]) => ({
    page, ...comparison(searchMetrics(current), searchMetrics(previous)),
  }))
  const coverage = query.get('startDate') === '2026-11-18' ? comparison(2, 0) : comparison(2, 2)
  return {
    ...dimensions,
    coverage,
    source: coverage.previous ? source : { ...source, state: 'unavailable' },
    totals: comparison(searchMetrics(16), searchMetrics(9)),
    pages,
    queries: [
      { query: 'homes for sale', ...comparison(searchMetrics(3), searchMetrics(2)) },
      ...Array.from({ length: 9 }, (_, index) => ({ query: 'housing ' + index, ...comparison(searchMetrics(2), searchMetrics(0)) })),
      { query: 'new apartments', ...comparison(searchMetrics(1), searchMetrics(3)) },
    ],
    daily: [
      { date: period.startDate, imported: true, ...searchMetrics(5) },
      { date: period.endDate, imported: true, ...searchMetrics(11) },
    ],
  }
}

function acquisitionReport(query) {
  const submissions = [
    { form: 'project-inquiry', page: projectPage, project: 'project-id', projectTitle: 'Oak Grove', count: 2 },
    { form: 'contact', page: null, project: null, projectTitle: null, count: 1 },
  ].filter(row => !query.has('form') || query.get('form') === row.form)
  const ga4Coverage = query.get('pageId') === 'project' ? comparison(0, 0) : comparison(1, 0)
  const channelTraffic = comparison(traffic(18, 1, 3), traffic(0, 0, 0))
  const submissionCount = submissions.reduce((total, row) => total + row.count, 0)
  return {
    ...dimensions,
    sources: { ga4: ga4Coverage.current ? source : emptySource, submissions: { ...source, timezone: 'UTC' } },
    ga4Coverage,
    totals: comparison(traffic(18, 1, 3, submissionCount), traffic(0, 0, 0, 1)),
    submissions,
    channelOptions: ['Organic Search', 'Paid Search', null],
    channels: [{ channel: 'Paid Search', ...channelTraffic }],
    landingPages: [{ page: promo, ...channelTraffic }, { page: unknown, ...comparison(traffic(2, 0, 0), traffic(0, 0, 0)) }],
    outcomes: ga4Coverage.current ? [{ form: 'project-inquiry', channel: 'Paid Search', page: promo, count: 1 }] : [],
    observedProjects: ga4Coverage.current ? [{ project: 'project-id', projectTitle: 'Oak Grove', channel: 'Paid Search', page: promo, count: 1 }] : [],
    daily: [
      { date: period.startDate, ga4Imported: !!ga4Coverage.current, ...traffic(18, 1, 3, 1) },
      { date: period.endDate, ga4Imported: false, ...traffic(0, 0, 0, submissionCount - 1) },
    ],
  }
}

async function open({ role, permissions, viewport }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles' })
  await context.addInitScript(() => localStorage.setItem('colorPreference', JSON.stringify('light')))
  const calls = []
  await context.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    assert.equal(url.origin, origin.origin)
    if (url.pathname === '/api/v1/carta/session') {
      const account = role ? { id: role, username: role, title: role, active: true, role } : null
      return route.fulfill({ json: { account, permissions } })
    }
    if (url.pathname === '/api/v1/carta/locales') return route.fulfill({ json: { defaultLocale: 'en', locales } })
    if (url.pathname === '/api/v1/carta/pages/tree') return route.fulfill({ json: { data: [{
      ...projectPage, locale: locales[0], slug: '/housing', urlPath: '/housing', parentId: null,
      seoDescription: '', published: true, modified: false, canEdit: true, canDelete: true,
    }] } })
    if (url.pathname.endsWith('/carta-analytics/search')) {
      calls.push(url)
      return route.fulfill({ json: searchReport(url.searchParams) })
    }
    if (url.pathname.endsWith('/carta-analytics/acquisition')) {
      calls.push(url)
      return route.fulfill({ json: acquisitionReport(url.searchParams) })
    }
    return route.fulfill({ status: 404, json: { error: 'fixture-missing', message: url.pathname } })
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(12_000)
  return { context, page, calls, errors }
}

const panel = (page, name) => page.getByRole('region', { name, exact: true })
const heading = (page, name) => page.getByRole('heading', { name, level: 1 })
const navigationQuery = page => new URL(page.url()).searchParams
const filter = (page, name) => page.getByRole('textbox', { name, exact: true })
const card = (page, label) => page.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) }).first()
const breakdown = (page, name) => page.getByRole('tab', { name, exact: true })
const filterArea = page => panel(page, 'Report filters')
async function chooseOption(page, area, current, next) {
  await area.getByPlaceholder(current).click()
  await page.getByRole('option', { name: next, exact: true }).click()
}
const moreFilters = page => page.getByRole('group', { name: 'More filters', exact: true })
async function openMoreFilters(page) {
  if (!await moreFilters(page).isVisible()) {
    await filterArea(page).getByRole('button', { name: /^More filters/ }).click()
    await moreFilters(page).waitFor()
  }
}
async function resetFilters(page) {
  await openMoreFilters(page)
  await moreFilters(page).getByRole('button', { name: 'Reset filters' }).click()
}
const desktopAccess = ['pages.read', 'pages.edit', 'pages.manage', 'analytics.search.read', 'analytics.acquisition.read']
try {
  const desktop = await open({ role: 'publisher', permissions: desktopAccess, viewport: { width: 1440, height: 920 } })
  const page = desktop.page
  await page.goto(new URL('/admin/pages', origin).href)
  const shortcut = page.getByRole('link', { name: 'View analytics' })
  await shortcut.waitFor()
  const sidebar = page.getByRole('navigation', { name: 'Main navigation' })
  const dashboard = sidebar.locator('section').first()
  await dashboard.getByRole('button', { name: 'Dashboard', exact: true }).waitFor()
  await sidebar.getByRole('link', { name: 'Pages', exact: true }).locator('.ri-file-copy-2-line').waitFor()
  assert.equal(await dashboard.getByRole('link', { name: 'Search Performance' }).getAttribute('href'), '/admin/dashboard/search')
  assert.equal(await dashboard.getByRole('link', { name: 'Acquisition & Conversions' }).getAttribute('href'), '/admin/dashboard/acquisition')
  const rowActions = page.getByRole('row').filter({ has: shortcut }).locator('[aria-label]')
  const labels = await rowActions.evaluateAll(elements => elements.map(element => element.getAttribute('aria-label')))
  assert.deepEqual(labels.filter(label => ['Open Editor', 'Edit', 'Add child page', 'View analytics', 'Delete'].includes(label)), [
    'Open Editor', 'Edit', 'Add child page', 'View analytics', 'Delete',
  ])
  await shortcut.click()
  await heading(page, 'Search Performance').locator('.ri-line-chart-line').waitFor()
  assert.equal(new URL(page.url()).pathname, '/admin/dashboard/search')
  const report = panel(page, 'Pages')
  await report.waitFor()
  assert.equal(navigationQuery(page).get('pageId'), 'project')
  assert.equal(navigationQuery(page).get('locale'), 'en')
  assert.equal(await report.getByRole('link', { name: 'Open Editor' }).getAttribute('href'), '/admin/editor?path=/housing')
  await resetFilters(page)
  await report.getByRole('link', { name: 'Promotion' }).waitFor()
  assert.equal(await report.getByRole('row').nth(1).getByRole('link', { name: 'Promotion', exact: true }).count(), 1)
  assert.match(await report.getByRole('row').nth(1).getByRole('link', { name: 'Open Editor' }).getAttribute('href'), /\/promotion-current$/)
  assert.equal(await page.locator('main').getByRole('link', { name: 'Acquisition & Conversions', exact: true }).count(), 0)
  const sort = page.getByRole('group', { name: 'Sort pages' })
  const tabs = page.getByRole('tablist', { name: 'Search breakdown' })
  const [sortBox, tabsBox] = await Promise.all([sort.boundingBox(), tabs.boundingBox()])
  assert(sortBox && tabsBox)
  assert(Math.abs(sortBox.y + sortBox.height / 2 - tabsBox.y - tabsBox.height / 2) < 4, 'Sort aligns with the tabs')
  const sortField = sort.getByRole('combobox')
  assert.equal(await sortField.inputValue(), 'Most clicks')
  await sortField.click()
  await page.getByRole('option', { name: 'Largest losses', exact: true }).click()
  assert.equal(await report.getByRole('row').nth(1).getByRole('link', { name: 'Housing', exact: true }).count(), 1)
  await breakdown(page, 'Search queries').click()
  const queries = panel(page, 'Search queries')
  await queries.getByText('homes for sale').waitFor()
  assert.equal(await queries.getByText('new apartments').count(), 0)
  await queries.getByRole('button', { name: 'Next page' }).click()
  assert.equal(await queries.getByText('homes for sale').count(), 0)
  const lastQuery = queries.getByRole('row').filter({ hasText: 'new apartments' })
  assert.equal(await lastQuery.getByRole('cell', { name: '-2', exact: true }).count(), 1)
  await queries.getByRole('button', { name: 'Previous page' }).click()
  await queries.getByText('homes for sale').waitFor()
  assert.equal(await page.getByText('Google omits some queries from this report.', { exact: true }).count(), 0)
  assert.equal(await report.count(), 0)
  await breakdown(page, 'Pages').click()
  assert.equal(await report.getByRole('link', { name: 'Open Editor' }).count(), 3)
  await page.screenshot({ path: join(output, 'search-desktop.png'), fullPage: true, animations: 'disabled' })

  const moreButton = filterArea(page).getByRole('button', { name: 'More filters', exact: true })
  assert.equal((await moreButton.innerText()).trim(), '')
  const dateRange = filter(page, 'Date range')
  assert.equal(await dateRange.inputValue(), '19 Nov 2026 - 20 Nov 2026')
  const calendar = page.getByRole('application')
  await dateRange.click()
  assert.equal(await calendar.getByRole('button', { name: 'Open time picker' }).count(), 0)
  assert.equal(await calendar.getByRole('button', { name: 'Select', exact: true }).count(), 0)
  await calendar.getByText('18', { exact: true }).click()
  assert.equal(navigationQuery(page).has('startDate'), false)
  const requestedRange = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname.endsWith('/carta-analytics/search')
      && url.searchParams.get('startDate') === '2026-11-18'
      && url.searchParams.get('endDate') === '2026-11-20'
  })
  await calendar.getByText('20', { exact: true }).click()
  assert.equal((await requestedRange).status(), 200)
  await calendar.waitFor({ state: 'hidden' })
  await dateRange.blur()
  assert.equal(await dateRange.inputValue(), '18 Nov 2026 - 20 Nov 2026')
  await openMoreFilters(page)
  await chooseOption(page, moreFilters(page), 'All languages', 'English')
  await page.waitForURL(url => url.searchParams.get('locale') === 'en-US')
  if (await moreFilters(page).isVisible()) await filterArea(page).getByRole('button', { name: /^More filters/ }).click()
  await chooseOption(page, filterArea(page), 'All pages', 'Housing')
  await page.waitForURL(url => url.searchParams.get('pageId') === 'project')
  const source = page.locator('summary').filter({ hasText: 'Google Search Console' })
  await source.getByText(/Import failed/).waitFor()
  await source.click()
  await source.locator('..').getByText(/Data through/).waitFor()
  await report.waitFor()
  assert.equal(await report.getByRole('columnheader', { name: 'Click change' }).count(), 0)
  assert.match(await report.getByRole('link', { name: 'Open Editor' }).getAttribute('href'), /\/en\/housing$/)
  await page.goto(new URL('/admin/analytics/acquisition?' + navigationQuery(page), origin).href)
  await page.waitForURL(url => url.pathname === '/admin/dashboard/acquisition')
  await heading(page, 'Acquisition & Conversions').locator('.ri-pie-chart-line').waitFor()
  assert.equal(await page.locator('main').getByRole('link', { name: 'Search Performance', exact: true }).count(), 0)
  await page.getByText('· Setup required', { exact: true }).waitFor()
  assert.equal(navigationQuery(page).get('pageId'), 'project')
  assert.equal(navigationQuery(page).get('locale'), 'en-US')
  assert.equal(navigationQuery(page).get('startDate'), '2026-11-18')
  assert.equal(await panel(page, 'Received submissions').getByText('Oak Grove').count(), 1)
  assert.match(await card(page, 'Sessions').innerText(), /—/)

  await resetFilters(page)
  await breakdown(page, 'Landing pages').click()
  await panel(page, 'Traffic by landing page').waitFor()
  assert.equal(await page.locator('summary').filter({ hasText: 'Google Analytics' }).count(), 0)
  assert.equal(await page.getByText('Ream submissions', { exact: true }).count(), 0)
  const unattributed = panel(page, 'Traffic by landing page').getByRole('row').filter({ hasText: 'Unattributed' })
  assert.equal(await unattributed.getByRole('link').count(), 0)
  await breakdown(page, 'GA4 project inquiries').click()
  const observed = panel(page, 'Observed project inquiries').getByRole('row').filter({ hasText: 'Oak Grove' })
  assert.match(await observed.innerText(), /Paid Search.*Promotion/s)
  await page.getByRole('heading', { name: 'Daily form activity' }).waitFor()
  assert.equal(await page.getByText('Missing data', { exact: true }).count(), 1)
  await chooseOption(page, filterArea(page), 'All channels', 'Paid Search')
  await page.waitForURL(url => url.searchParams.get('channel') === 'Paid Search')
  await openMoreFilters(page)
  await chooseOption(page, moreFilters(page), 'All forms', 'Project inquiry')
  await page.waitForURL(url => url.searchParams.get('form') === 'project-inquiry')
  await breakdown(page, 'Submissions').click()
  await panel(page, 'Received submissions').waitFor()
  assert.match(await card(page, 'Received submissions').innerText(), /\b2\b/)
  assert.match(await card(page, 'Sessions').innerText(), /\b18\b/)
  assert.equal(desktop.calls.at(-1).searchParams.get('channel'), 'Paid Search')
  assert.equal(desktop.calls.at(-1).searchParams.get('form'), 'project-inquiry')
  await page.screenshot({ path: join(output, 'acquisition-desktop.png'), fullPage: true, animations: 'disabled' })
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Search Performance' }).click()
  await heading(page, 'Search Performance').waitFor()
  assert.equal(navigationQuery(page).has('channel'), false)
  assert.equal(navigationQuery(page).has('form'), false)
  assert.deepEqual(desktop.errors, [])

  const mobile = await open({ role: 'publisher', permissions: desktopAccess, viewport: { width: 360, height: 760 } })
  await mobile.page.goto(new URL('/admin/dashboard/search', origin).href)
  await panel(mobile.page, 'Pages').waitFor()
  await mobile.page.getByRole('button', { name: 'Open navigation' }).click()
  const menu = mobile.page.getByRole('navigation', { name: 'Mobile navigation' })
  const mobileDashboard = menu.locator('section').first()
  await mobileDashboard.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor()
  await mobileDashboard.getByRole('link', { name: 'Acquisition & Conversions' }).click()
  await mobile.page.waitForURL(url => url.pathname === '/admin/dashboard/acquisition')
  await breakdown(mobile.page, 'Landing pages').click()
  await panel(mobile.page, 'Traffic by landing page').waitFor()
  assert.equal(await mobile.page.locator('main').evaluate(main => main.scrollWidth <= main.clientWidth + 1), true)
  const landingReport = panel(mobile.page, 'Traffic by landing page')
  const lastColumn = landingReport.getByRole('columnheader', { name: 'Contact clicks' })
  const visible = () => lastColumn.evaluate(column => column.getBoundingClientRect().right <= window.innerWidth)
  assert.equal(await visible(), false)
  await lastColumn.scrollIntoViewIfNeeded()
  assert.equal(await visible(), true, 'The last metric is reachable without widening the dashboard.')
  await landingReport.getByRole('columnheader', { name: 'Landing page' }).scrollIntoViewIfNeeded()
  await chooseOption(mobile.page, filterArea(mobile.page), 'All channels', 'Paid Search')
  await mobile.page.waitForURL(url => url.searchParams.get('channel') === 'Paid Search')
  await panel(mobile.page, 'Traffic by landing page').waitFor()
  await heading(mobile.page, 'Acquisition & Conversions').evaluate(element => {
    element.scrollIntoView({ block: 'start', behavior: 'instant' })
  })
  await mobile.page.screenshot({ path: join(output, 'acquisition-mobile.png'), fullPage: true, animations: 'disabled' })
  assert.deepEqual(mobile.errors, [])

  const restricted = await open({ role: 'author', permissions: ['pages.read', 'analytics.search.read'] })
  await restricted.page.goto(new URL('/admin/dashboard', origin).href)
  await restricted.page.waitForURL(url => url.pathname === '/admin/dashboard/search')
  await panel(restricted.page, 'Pages').waitFor()
  await restricted.page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Search Performance', exact: true }).waitFor()
  assert.equal(await restricted.page.getByRole('link', { name: 'Open Editor' }).count(), 0)
  assert.equal(await restricted.page.getByRole('link', { name: 'Acquisition & Conversions' }).count(), 0)
  await restricted.page.goto(new URL('/admin/dashboard/acquisition', origin).href)
  await heading(restricted.page, 'Pages').waitFor()
  assert(restricted.calls.every(url => url.pathname.endsWith('/search')))

  const anonymous = await open({ permissions: [] })
  await anonymous.page.goto(new URL('/admin/analytics/search', origin).href)
  await anonymous.page.waitForURL(url => url.pathname === '/admin/login')
  assert.equal(navigationQuery(anonymous.page).get('redirect'), '/dashboard/search')
  console.log(`Analytics dashboard verification passed. Browser captures are in ${output}`)
} finally {
  await browser.close()
}
