<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { AnalyticsPage, SearchMetrics, SearchReport, SearchReportQuery } from '@carta/contracts'
import ReportPage from './ReportPage.vue'
import ReportTable from './ReportTable.vue'
import { change, metric, pageFilters } from './report'

type Result = { key: string; label: string; page?: AnalyticsPage; current: SearchMetrics; previous: SearchMetrics }

const props = defineProps<{
  title: string
  dimension: 'Page' | 'Query'
  description?: string
  rows: readonly Result[]
  locales: SearchReport['locales']
  filters: SearchReportQuery
  comparable: boolean
  empty: string
}>()

const sort = ref('clicks')
const columns = computed(() => [
  props.dimension, 'Clicks', ...(props.comparable ? ['Click change'] : []), 'Impressions', 'CTR', 'Avg. position',
])
const clickChange = ({ current, previous }: Result) => current.clicks - previous.clicks
const rowsByMetric = computed(() => [...props.rows].sort((left, right) => {
  if (sort.value === 'gain') return clickChange(right) - clickChange(left)
  if (sort.value === 'loss') return clickChange(left) - clickChange(right)
  return right.current.clicks - left.current.clicks || right.current.impressions - left.current.impressions
}))
watch(() => props.comparable, comparable => { if (!comparable) sort.value = 'clicks' })

function resultRoute(page: AnalyticsPage) {
  return { name: 'analytics-search', query: pageFilters(props.filters, page) }
}

function language(page: AnalyticsPage) {
  return props.locales.find(locale => locale.name === page.locale)?.label
}
</script>

<template>
  <ReportTable :title="title" :description="description" :columns="columns" :rows="rowsByMetric" :row-key="row => row.key" :empty="empty">
    <template v-if="comparable && rows.length > 1" #controls>
      <select v-model="sort" :aria-label="'Sort ' + title.toLowerCase()" class="h-9 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-sm text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <option value="clicks">Most clicks</option>
        <option value="gain">Largest click gains</option>
        <option value="loss">Largest click losses</option>
      </select>
    </template>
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
