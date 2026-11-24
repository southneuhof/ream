<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SelectInput from '@southneuhof/loom/components/inputs/SelectInput.vue'
import type { SelectModelValue } from '@southneuhof/loom/components/inputs/selectInput.types'
import type { SearchMetrics } from '@carta/contracts'
import { api } from '../../framework/apostrophe/actions'
import { dashboardReports } from '../../manifest/navigation'
import ReportBreakdown from './ReportBreakdown.vue'
import ReportFilters from './ReportFilters.vue'
import ReportHeading from './ReportHeading.vue'
import ReportMetrics from './ReportMetrics.vue'
import ReportNotice from './ReportNotice.vue'
import ReportDiagnostic from './ReportDiagnostic.vue'
import ReportTrend from './ReportTrend.vue'
import SearchResults from './SearchResults.vue'
import { change, metric, periodLength, reportPeriod, sharedFilters, useAnalyticsReport } from './report'

const { title, icon } = dashboardReports.search

const state = useAnalyticsReport({ name: 'search', load: (query, signal) => api.analytics.search(sharedFilters(query), signal) })
const { report, directory, filters, loading, error, invalidLink, changeFilters, resetFilters, retry } = state

const comparable = computed(() => {
  const data = report.value
  return !!data && data.coverage.current === periodLength(data.period) && data.coverage.previous === periodLength(data.comparisonPeriod)
})
const empty = computed(() => !report.value?.coverage.current
  ? 'No Search Console data for these dates.'
  : 'No search activity matches these filters.')
const definitions = [
  { key: 'clicks', label: 'Clicks', style: 'count' },
  { key: 'impressions', label: 'Impressions', style: 'count' },
  { key: 'ctr', label: 'Click-through rate', style: 'percent' },
  { key: 'position', label: 'Average position', style: 'decimal' },
] as const satisfies readonly { key: keyof SearchMetrics; label: string; style: 'count' | 'percent' | 'decimal' }[]

const breakdown = ref<string>()
const breakdowns = [
  { value: 'pages', label: 'Pages' },
  { value: 'queries', label: 'Search queries' },
] as const

const sortOptions = [
  { id: 'clicks', name: 'Most clicks' },
  { id: 'gain', name: 'Largest gains' },
  { id: 'loss', name: 'Largest losses' },
]
const sort = ref('clicks')
watch(breakdown, () => { sort.value = 'clicks' })
watch(report, value => {
  if (value && !comparable.value) sort.value = 'clicks'
})

function changeSort(value: SelectModelValue | undefined) {
  if (typeof value === 'string') sort.value = value
}

const metrics = computed(() => {
  const data = report.value
  if (!data) return []
  return definitions.map(({ key, label, style }) => {
    const current = data.coverage.current ? data.totals.current[key] : null
    const previous = data.totals.previous[key]
    const value = metric(current, style)
    if (current === null || !comparable.value || previous === null) return { label, value }

    const difference = key === 'position' ? Math.round((current - previous) * 10) / 10 : current - previous
    if (key === 'position') {
      const detail = difference ? `${metric(Math.abs(difference), 'decimal')} ${difference < 0 ? 'better' : 'worse'}` : '0'
      return { label, value, detail, tone: difference < 0 ? 'positive' as const : difference > 0 ? 'negative' as const : undefined }
    }
    const detail = difference === 0 ? '0' : key === 'ctr' ? change(difference * 100) + ' pp' : change(difference)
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
  <section class="grid min-w-0 content-start gap-5 pb-4 sm:gap-6">
    <ReportHeading :title="title" :icon="icon">
      <ReportFilters :filters="filters" :directory="directory" :change="changeFilters" @reset="resetFilters" />
    </ReportHeading>
    <ReportNotice v-if="loading || invalidLink || error" :loading="loading" :invalid-link="invalidLink" :failed="!!error" @reset="resetFilters" @retry="retry" />
    <template v-if="report">
      <section aria-label="Search metrics" class="min-w-0">
        <p v-if="comparable" class="mb-1 text-right text-xs leading-5 text-on-surface-variant">
          vs. {{ reportPeriod(report.comparisonPeriod) }}
        </p>
        <ReportMetrics :metrics="metrics" />
      </section>
      <ReportTrend v-if="report.coverage.current && trend.length > 1" title="Daily search clicks" :series="['Clicks']" :days="trend" />
      <ReportBreakdown v-model="breakdown" :options="breakdowns" initial="pages" label="Search breakdown">
        <template #actions="{ active }">
          <div
            v-if="comparable && (active === 'pages' ? pages.length : queries.length) > 1"
            role="group"
            :aria-label="active === 'pages' ? 'Sort pages' : 'Sort search queries'"
          >
            <SelectInput
              :model-value="sort"
              :data="sortOptions"
              :searchable="false"
              :clearable="false"
              @update:model-value="changeSort"
            />
          </div>
        </template>
        <template #default="{ active }">
          <SearchResults
            v-if="active === 'pages'"
            title="Pages"
            dimension="Page"
            :rows="pages"
            :filters="filters"
            :locales="report.locales"
            :comparable="comparable"
            :sort="sort"
            :empty="empty"
          />
          <SearchResults
            v-else
            title="Search queries"
            dimension="Query"
            :rows="queries"
            :filters="filters"
            :locales="report.locales"
            :comparable="comparable"
            :sort="sort"
            :empty="report.coverage.current ? 'No queries reported for these filters.' : empty"
          />
        </template>
      </ReportBreakdown>
      <ReportDiagnostic :source="report.source" title="Google Search Console" />
    </template>
  </section>
</template>
