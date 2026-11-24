<script setup lang="ts">
import { computed } from 'vue'
import type { AnalyticsPage, SearchMetrics, SearchReport, SearchReportQuery } from '@carta/contracts'
import ReportPage from './ReportPage.vue'
import ReportTable from './ReportTable.vue'
import { change, metric, pageFilters } from './report'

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

const columns = computed(() => [
  props.dimension, 'Clicks', ...(props.comparable ? ['Click change'] : []), 'Impressions', 'CTR', 'Avg. position',
])
const clickChange = ({ current, previous }: Result) => current.clicks - previous.clicks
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
    <template #row="{ row }">
      <td>
        <ReportPage v-if="row.page" :page="row.page" :drilldown="resultRoute(row.page)" :language="language(row.page)" allow-editor />
        <span v-else class="min-w-36 break-words font-medium">{{ row.label }}</span>
      </td>
      <td class="report-number">{{ metric(row.current.clicks) }}</td>
      <td v-if="comparable" class="report-number">
        <span :class="{ 'text-success': clickChange(row) > 0, 'text-error': clickChange(row) < 0 }">{{ change(clickChange(row)) }}</span>
      </td>
      <td class="report-number">{{ metric(row.current.impressions) }}</td>
      <td class="report-number">{{ metric(row.current.ctr, 'percent') }}</td>
      <td class="report-number">{{ metric(row.current.position, 'decimal') }}</td>
    </template>
  </ReportTable>
</template>
