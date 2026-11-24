<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { AcquisitionMetrics, AnalyticsPage } from '@carta/contracts'
import { api } from '../../framework/apostrophe/actions'
import { allows } from '../../session'
import ReportFilters from './ReportFilters.vue'
import ReportHeading from './ReportHeading.vue'
import ReportMetrics from './ReportMetrics.vue'
import ReportNotice from './ReportNotice.vue'
import ReportPage from './ReportPage.vue'
import ReportSource from './ReportSource.vue'
import ReportTable from './ReportTable.vue'
import ReportTrend from './ReportTrend.vue'
import { change, channelLabel, formLabels, metric, pageFilters, periodLength, reportPeriod, sharedFilters, useAnalyticsReport } from './report'

const { report, directory, filters, loading, error, invalidLink, applyFilters, resetFilters, retry } =
  useAnalyticsReport({ name: 'acquisition', load: api.analytics.acquisition })

const definitions = [
  { key: 'submissions', label: 'Received submissions', source: 'Ream · All channels' },
  { key: 'sessions', label: 'Sessions', source: 'Google Analytics' },
  { key: 'completions', label: 'Observed completions', source: 'Google Analytics' },
  { key: 'contactClicks', label: 'Contact clicks', source: 'Google Analytics' },
] as const satisfies readonly { key: keyof AcquisitionMetrics; label: string; source: string }[]
const trafficMetrics = ['Sessions', 'Observed completions', 'Contact clicks']
const drilldownClass = 'font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-primary'

const ga4Comparable = computed(() => {
  const data = report.value
  return !!data && data.ga4Coverage.current === periodLength(data.period)
    && data.ga4Coverage.previous === periodLength(data.comparisonPeriod)
})
const submissionsAvailable = computed(() => report.value?.sources.submissions.state === 'ready'
  || report.value?.sources.submissions.state === 'empty')
const ga4Empty = computed(() => !report.value?.ga4Coverage.current
  ? 'No Google Analytics dates have been imported for this period.'
  : 'No Google Analytics activity matches these filters.')
const crossLink = computed(() => allows('analytics.search.read')
  ? { name: 'analytics-search' as const, label: 'Search Performance', query: sharedFilters(filters.value, report.value?.period) }
  : undefined)

const cards = computed(() => {
  const data = report.value
  if (!data) return []
  return definitions.map(({ key, label, source }) => {
    const received = key === 'submissions'
    const available = received ? submissionsAvailable.value : data.ga4Coverage.current > 0
    const comparable = received ? submissionsAvailable.value : ga4Comparable.value
    const difference = data.totals.current[key] - data.totals.previous[key]
    const comparison = difference ? change(difference) : 'No change'
    return {
      label,
      value: metric(available ? data.totals.current[key] : null),
      detail: available && comparable ? `${source} · ${comparison}` : source,
    }
  })
})
const formsReceived = computed(() => {
  const counts = { contact: 0, 'project-inquiry': 0, 'document-request': 0 }
  for (const row of report.value?.submissions ?? []) counts[row.form] += row.count
  return counts
})
const channels = computed(() => report.value?.ga4Coverage.current
  ? report.value.channels.filter(row => hasTraffic(row.current))
  : [])
const landingPages = computed(() => report.value?.ga4Coverage.current
  ? report.value.landingPages.filter(row => hasTraffic(row.current))
  : [])
const trend = computed(() => report.value?.daily.map(day => ({
  date: day.date,
  values: [submissionsAvailable.value ? day.submissions : null, day.ga4Imported ? day.completions : null],
})) ?? [])

function hasTraffic(row: AcquisitionMetrics) {
  return row.sessions > 0 || row.completions > 0 || row.contactClicks > 0
}

function landingRoute(page: AnalyticsPage) {
  if (page.url === '(not set)') return
  return { name: 'analytics-acquisition', query: { ...filters.value, ...pageFilters(filters.value, page) } }
}

function channelRoute(channel: string | null) {
  return { name: 'analytics-acquisition', query: { ...filters.value, channel: channel ?? '(not set)' } }
}

function pageKey(page: AnalyticsPage) {
  return JSON.stringify([page.id, page.locale, page.url])
}

function language(page: AnalyticsPage) {
  return report.value?.locales.find(locale => locale.name === page.locale)?.label
}
</script>

<template>
  <section class="grid min-w-0 gap-5 pb-4">
    <ReportHeading
      title="Acquisition & Conversions"
      description="Track where visits begin and which forms people submit."
      :link="crossLink"
    />
    <ReportFilters :filters="filters" :directory="directory" :channel-options="directory?.channelOptions ?? []" :apply="applyFilters" @reset="resetFilters" />
    <ReportNotice :loading="loading" :invalid-link="invalidLink" :failed="!!error" @reset="resetFilters" @retry="retry" />
    <template v-if="report">
      <div class="grid min-w-0 gap-3 sm:grid-cols-2">
        <ReportSource
          title="Google Analytics"
          :source="report.sources.ga4"
          :coverage="{ imported: report.ga4Coverage.current, days: periodLength(report.period) }"
        />
        <ReportSource title="Ream submissions" :source="report.sources.submissions" live />
      </div>

      <section aria-labelledby="acquisition-overview">
        <div class="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="acquisition-overview" class="text-base font-semibold">Acquisition overview</h2>
          <p class="text-xs text-on-surface-variant">
            {{ reportPeriod(report.period) }}
            <template v-if="ga4Comparable || submissionsAvailable"> · Compared with {{ reportPeriod(report.comparisonPeriod) }}</template>
          </p>
        </div>
        <ReportMetrics :cards="cards" />
        <p class="mt-3 text-sm text-on-surface-variant">
          Channel filters apply to Google Analytics. The page filter uses the session landing page in Google Analytics and the submission page in Ream.
          <template v-if="filters.form"> The outcome filter applies to submissions and completions.</template>
        </p>
      </section>

      <ReportTrend
        v-if="(submissionsAvailable || report.ga4Coverage.current) && trend.length > 1"
        title="Daily form activity"
        :series="['Received in Ream, all channels', 'Observed in Google Analytics']"
        :days="trend"
      />

      <ReportTable
        title="Received submissions"
        description="Forms saved in Ream across all channels, including visits without analytics consent."
        :columns="['Form', 'Submission page', 'Requested project', 'Received']"
        :dimensions="3"
        :rows="report.submissions"
        :row-key="row => JSON.stringify([row.form, row.page && pageKey(row.page), row.project])"
        :empty="submissionsAvailable ? 'No submissions match these filters.' : 'Submission data is unavailable.'"
      >
        <template v-if="submissionsAvailable" #controls>
          <dl class="flex flex-wrap gap-2 text-xs">
            <div v-for="(label, form) in formLabels" v-show="!filters.form || filters.form === form" :key="form" class="flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-2">
              <dt class="text-on-surface-variant">{{ label }}</dt>
              <dd class="font-semibold tabular-nums">{{ metric(formsReceived[form]) }}</dd>
            </div>
          </dl>
        </template>
        <template #row="{ row }">
          <td class="min-w-32 font-medium">{{ formLabels[row.form] }}</td>
          <td>
            <ReportPage v-if="row.page" :page="row.page" :language="language(row.page)" />
            <span v-else class="text-on-surface-variant">Unattributed</span>
          </td>
          <td class="min-w-32 break-words">{{ row.projectTitle ?? row.project ?? '—' }}</td>
          <td class="report-number">{{ metric(row.count) }}</td>
        </template>
      </ReportTable>

      <ReportTable
        title="Traffic by channel"
        :columns="['Channel', ...trafficMetrics]"
        :rows="channels"
        :row-key="row => row.channel ?? '(not set)'"
        :empty="ga4Empty"
      >
        <template #row="{ row }">
          <td class="min-w-32">
            <RouterLink :to="channelRoute(row.channel)" :class="drilldownClass">{{ channelLabel(row.channel) }}</RouterLink>
          </td>
          <td class="report-number">{{ metric(row.current.sessions) }}</td>
          <td class="report-number">{{ metric(row.current.completions) }}</td>
          <td class="report-number">{{ metric(row.current.contactClicks) }}</td>
        </template>
      </ReportTable>
      <ReportTable
        title="Traffic by landing page"
        :columns="['Landing page', ...trafficMetrics]"
        :rows="landingPages"
        :row-key="row => pageKey(row.page)"
        :empty="ga4Empty"
      >
        <template #row="{ row }">
          <td><ReportPage :page="row.page" :language="language(row.page)" :drilldown="landingRoute(row.page)" /></td>
          <td class="report-number">{{ metric(row.current.sessions) }}</td>
          <td class="report-number">{{ metric(row.current.completions) }}</td>
          <td class="report-number">{{ metric(row.current.contactClicks) }}</td>
        </template>
      </ReportTable>
      <ReportTable
        title="Observed completions"
        description="Successful form events recorded by Google Analytics."
        :columns="['Form', 'Channel', 'Session landing page', 'Completions']"
        :dimensions="3"
        :rows="report.outcomes"
        :row-key="row => JSON.stringify([row.form, row.channel, pageKey(row.page)])"
        :empty="report.ga4Coverage.current ? 'No form completions were observed for these filters.' : ga4Empty"
      >
        <template #row="{ row }">
          <td class="min-w-32 font-medium">{{ formLabels[row.form] }}</td>
          <td>
            <RouterLink :to="channelRoute(row.channel)" :class="drilldownClass">{{ channelLabel(row.channel) }}</RouterLink>
          </td>
          <td><ReportPage :page="row.page" :language="language(row.page)" :drilldown="landingRoute(row.page)" /></td>
          <td class="report-number">{{ metric(row.count) }}</td>
        </template>
      </ReportTable>
      <ReportTable
        v-if="report.observedProjects?.length"
        title="Observed project inquiries"
        :columns="['Requested project', 'Channel', 'Session landing page', 'Completions']"
        :dimensions="3"
        :rows="report.observedProjects"
        :row-key="row => JSON.stringify([row.project, row.channel, pageKey(row.page)])"
        empty="No projects were attributed to observed inquiries."
      >
        <template #row="{ row }">
          <td class="min-w-32 break-words font-medium">{{ row.projectTitle ?? row.project }}</td>
          <td>
            <RouterLink :to="channelRoute(row.channel)" :class="drilldownClass">{{ channelLabel(row.channel) }}</RouterLink>
          </td>
          <td><ReportPage :page="row.page" :language="language(row.page)" :drilldown="landingRoute(row.page)" /></td>
          <td class="report-number">{{ metric(row.count) }}</td>
        </template>
      </ReportTable>
    </template>
  </section>
</template>
