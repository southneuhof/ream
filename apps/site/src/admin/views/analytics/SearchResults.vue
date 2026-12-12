<script setup lang="ts">
import { computed } from 'vue'
import type { AnalyticsPage, SearchMetrics, SearchReport, SearchReportQuery } from '@carta/contracts'
import ReportPage from './ReportPage.vue'
import ReportTable from './ReportTable.vue'
import { change, metric, numericColumn, pageFilters } from './report'

type Result = { key: string; label: string; page?: AnalyticsPage; current: SearchMetrics; previous: SearchMetrics }

const props = defineProps<{
  title: string
  dimension: 'Page' | 'Query'
  rows: readonly Result[]
  locales: SearchReport['locales']
  filters: SearchReportQuery
  comparable: boolean
  sort: string
  empty: string
}>()

const clickChange = ({ current, previous }: Result) => current.clicks - previous.clicks
const columns = computed(() => ({
  label: { label: props.dimension },
  clicks: { label: 'Clicks', ...numericColumn, read: (row: Result) => metric(row.current.clicks) },
  ...(props.comparable && { change: { label: 'Click change', ...numericColumn, read: clickChange } }),
  impressions: { label: 'Impressions', ...numericColumn, read: (row: Result) => metric(row.current.impressions) },
  ctr: { label: 'CTR', ...numericColumn, read: (row: Result) => metric(row.current.ctr, 'percent') },
  position: { label: 'Avg. position', ...numericColumn, read: (row: Result) => metric(row.current.position, 'decimal') },
}))
const rowsByMetric = computed(() => [...props.rows].sort((left, right) => {
  if (props.sort === 'gain') return clickChange(right) - clickChange(left)
  if (props.sort === 'loss') return clickChange(left) - clickChange(right)
  return right.current.clicks - left.current.clicks || right.current.impressions - left.current.impressions
}))

function resultRoute(page: AnalyticsPage) {
  return { name: 'analytics-search', query: pageFilters(props.filters, page) }
}

function language(page: AnalyticsPage) {
  return props.locales.find(locale => locale.name === page.locale)?.label
}
</script>

<template>
  <ReportTable :title="title" :columns="columns" :rows="rowsByMetric" :row-key="row => row.key" :empty="empty">
    <template #cell:label="{ record }">
      <ReportPage v-if="record.page" :page="record.page" :drilldown="resultRoute(record.page)" :language="language(record.page)" allow-editor />
      <span v-else class="min-w-36 whitespace-normal break-words font-medium">{{ record.label }}</span>
    </template>
    <template #cell:change="{ record }">
      <span :class="{ 'text-success': clickChange(record) > 0, 'text-error': clickChange(record) < 0 }">{{ change(clickChange(record)) }}</span>
    </template>
  </ReportTable>
</template>
