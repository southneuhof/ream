<script setup lang="ts">
import { computed } from 'vue'
import type { SearchMetrics } from '@carta/contracts'
import { api } from '../../framework/apostrophe/actions'
import { allows } from '../../session'
import ReportFilters from './ReportFilters.vue'
import ReportHeading from './ReportHeading.vue'
import ReportMetrics from './ReportMetrics.vue'
import ReportNotice from './ReportNotice.vue'
import ReportSource from './ReportSource.vue'
import ReportTrend from './ReportTrend.vue'
import SearchResults from './SearchResults.vue'
import { change, metric, periodLength, reportPeriod, sharedFilters, useAnalyticsReport } from './report'

const state = useAnalyticsReport({ name: 'search', load: (query, signal) => api.analytics.search(sharedFilters(query), signal) })
const { report, directory, filters, loading, error, invalidLink, applyFilters, resetFilters, retry } = state

const comparable = computed(() => {
  const data = report.value
  return !!data && data.coverage.current === periodLength(data.period) && data.coverage.previous === periodLength(data.comparisonPeriod)
})
const empty = computed(() => !report.value?.coverage.current
  ? 'No Search Console dates have been imported for this period.'
  : 'No search activity matches these filters.')
const crossLink = computed(() => allows('analytics.acquisition.read')
  ? { name: 'analytics-acquisition' as const, label: 'Acquisition & Conversions', query: sharedFilters(filters.value, report.value?.period) }
  : undefined)

const definitions = [
  { key: 'clicks', label: 'Clicks', style: 'count' },
  { key: 'impressions', label: 'Impressions', style: 'count' },
  { key: 'ctr', label: 'Click-through rate', style: 'percent' },
  { key: 'position', label: 'Average position', style: 'decimal' },
] as const satisfies readonly { key: keyof SearchMetrics; label: string; style: 'count' | 'percent' | 'decimal' }[]

const cards = computed(() => {
  const data = report.value
  if (!data) return []
  return definitions.map(({ key, label, style }) => {
    const current = data.coverage.current ? data.totals.current[key] : null
    const previous = data.totals.previous[key]
    const value = metric(current, style)
    if (current === null) return { label, value, detail: 'No data for this period' }
    if (!comparable.value || previous === null) return { label, value, detail: 'Comparison unavailable' }

    const difference = key === 'position' ? Math.round((current - previous) * 10) / 10 : current - previous
    if (key === 'position') {
      const detail = difference ? `${metric(Math.abs(difference), 'decimal')} ${difference < 0 ? 'better' : 'worse'}` : 'No change'
      return { label, value, detail, tone: difference < 0 ? 'positive' as const : difference > 0 ? 'negative' as const : undefined }
    }
    const detail = difference === 0 ? 'No change' : key === 'ctr' ? change(difference * 100) + ' pp' : change(difference)
    return { label, value, detail, tone: difference > 0 ? 'positive' as const : difference < 0 ? 'negative' as const : undefined }
  })
})
const pages = computed(() => report.value?.coverage.current ? report.value.pages.map(row => ({
  ...row,
  key: JSON.stringify([row.page.id, row.page.locale, row.page.url]),
  label: row.page.title ?? row.page.url,
})) : [])
const queries = computed(() => report.value?.coverage.current ? report.value.queries.map(row => ({
  ...row, key: row.query, label: row.query,
})) : [])
const trend = computed(() => report.value?.daily.map(day => ({ date: day.date, values: [day.imported ? day.clicks : null] })) ?? [])
</script>

<template>
  <section class="grid min-w-0 gap-5 pb-4">
    <ReportHeading
      title="Search Performance"
      description="See which pages and queries bring people to your site from Google Search."
      :link="crossLink"
    />
    <ReportFilters :filters="filters" :directory="directory" :apply="applyFilters" @reset="resetFilters" />
    <ReportNotice :loading="loading" :invalid-link="invalidLink" :failed="!!error" @reset="resetFilters" @retry="retry" />
    <template v-if="report">
      <ReportSource
        title="Google Search Console"
        :source="report.source"
        :coverage="{ imported: report.coverage.current, days: periodLength(report.period) }"
      />

      <section aria-labelledby="search-overview">
        <div class="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="search-overview" class="text-base font-semibold">Search overview</h2>
          <p class="text-xs text-on-surface-variant">
            {{ reportPeriod(report.period) }}
            <template v-if="comparable"> · Compared with {{ reportPeriod(report.comparisonPeriod) }}</template>
          </p>
        </div>
        <ReportMetrics :cards="cards" />
      </section>
      <ReportTrend v-if="report.coverage.current && trend.length > 1" title="Daily search clicks" :series="['Search clicks']" :days="trend" />
      <SearchResults
        title="Pages"
        dimension="Page"
        :rows="pages"
        :filters="filters"
        :locales="report.locales"
        :comparable="comparable"
        :empty="empty"
      />
      <SearchResults
        title="Search queries"
        dimension="Query"
        description="Google only reports disclosed queries. Query metrics can account for part of the site totals."
        :rows="queries"
        :filters="filters"
        :locales="report.locales"
        :comparable="comparable"
        :empty="report.coverage.current ? 'Google disclosed no queries for these filters.' : empty"
      />
    </template>
  </section>
</template>
