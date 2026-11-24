import * as contracts from '@carta/contracts'
import { endpoint, parse } from '../../lib/http.js'
import { addDays, dateInZone } from '../../lib/analytics/dates.js'
import { analyticsSettings, googleReporting, GoogleReportingError } from '../../lib/analytics/google.js'
import { rememberCatalog, rememberPreviousPage, rememberPublishedPage } from '../../lib/analytics/pages.js'
import { acquisitionReportFor, searchReportFor } from '../../lib/analytics/reports.js'
import { analyticsStore, importSource, sourceStatus } from '../../lib/analytics/store.js'

const sources = ['search', 'ga4']

function taskSources(argv) {
  if (!argv.source) return sources
  if (!sources.includes(argv.source)) throw new Error('Choose --source=search or --source=ga4.')
  return [argv.source]
}

function taskPeriod(argv) {
  const input = { startDate: argv['start-date'], endDate: argv['end-date'] }
  if (!input.startDate && !input.endDate) return undefined
  const period = contracts.searchReportQuery.safeParse(input)
  if (!period.success || period.data.endDate > addDays(dateInZone(new Date(), 'UTC'), -1)) {
    throw new Error('Use --start-date=YYYY-MM-DD and --end-date=YYYY-MM-DD for a past range of 1 to 366 days.')
  }
  return period.data
}

export default {
  async init(self) {
    self.store = await analyticsStore(self.apos.db)
    self.settings = analyticsSettings()
    self.provider = googleReporting(self.settings)
  },
  handlers(self) {
    const capture = (fn, doc) => fn(self.store, self.apos, self.settings.origin, doc).catch(error => {
      self.apos.util.error('Could not record an analytics page URL.', error)
    })
    return {
      '@apostrophecms/doc-type:beforeSave': {
        capturePreviousAnalyticsUrl(req, doc) {
          return capture(rememberPreviousPage, doc)
        },
      },
      '@apostrophecms/doc-type:afterSave': {
        capturePublishedAnalyticsUrl(req, doc) {
          return capture(rememberPublishedPage, doc)
        },
      },
      '@apostrophecms/doc-type:beforeDelete': {
        captureDeletedAnalyticsUrl(req, doc) {
          return capture(rememberPublishedPage, doc)
        },
      },
    }
  },
  routes(self) {
    const args = { store: self.store, provider: self.provider, settings: self.settings, apos: self.apos }
    return {
      get: {
        search: endpoint(contracts.searchReport, 'analytics.search.read', req =>
          searchReportFor({ ...args, req, query: parse(contracts.searchReportQuery, req.query) })),
        acquisition: endpoint(contracts.acquisitionReport, 'analytics.acquisition.read', req =>
          acquisitionReportFor({ ...args, req, query: parse(contracts.acquisitionReportQuery, req.query) })),
      },
    }
  },
  tasks(self) {
    return {
      check: {
        usage: 'Check GA4 and Search Console access without importing reports. Optionally pass --source=ga4 or --source=search.',
        async task(argv) {
          const results = await Promise.all(taskSources(argv).map(async source => {
            try {
              const data = await self.provider.check(source)
              return { source, ...data }
            } catch (error) {
              if (!(error instanceof GoogleReportingError)) throw error
              return { source, state: error.state, detail: error.message, timezone: null }
            }
          }))
          console.log(JSON.stringify(results))
          if (results.some(({ state }) => state === 'denied' || state === 'unavailable')) {
            throw new Error('A Google reporting connection could not be read.')
          }
        },
      },
      import: {
        usage: 'Import Google reports. Backfills missing dates and refreshes recent ones unless a date range is provided.',
        async task(argv) {
          const period = taskPeriod(argv)
          const selected = taskSources(argv)
          await self.apos.lock.withLock('cartaAnalyticsImport', async () => {
            if (selected.some(source => self.provider.configured[source])) {
              await rememberCatalog(self.store, self.apos, self.settings.origin)
            }
            const results = await Promise.allSettled(selected.map(async source => ({
              source,
              ...(await importSource({ store: self.store, provider: self.provider, source, period })),
            })))
            const output = results.map((result, index) => result.status === 'fulfilled'
              ? result.value
              : { source: selected[index], ...sourceStatus({ state: 'unavailable' }) })
            console.log(JSON.stringify(output))
            const failures = results.flatMap(result => result.status === 'rejected' ? [result.reason] : [])
            if (failures.length) throw new AggregateError(failures, 'Could not store analytics.')
            if (output.some(({ state }) => state === 'denied' || state === 'unavailable')) {
              throw new Error('A Google reporting import could not finish.')
            }
          })
        },
      },
    }
  },
}
