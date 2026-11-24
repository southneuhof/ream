<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { AcquisitionMetrics, AnalyticsPage } from '@carta/contracts'
import { api } from '../../framework/apostrophe/actions'
import { dashboardReports } from '../../manifest/navigation'
import ReportBreakdown from './ReportBreakdown.vue'
import ReportFilters from './ReportFilters.vue'
import ReportHeading from './ReportHeading.vue'
import ReportMetrics from './ReportMetrics.vue'
import ReportNotice from './ReportNotice.vue'
import ReportPage from './ReportPage.vue'
import ReportDiagnostic from './ReportDiagnostic.vue'
import ReportTable from './ReportTable.vue'
import ReportTrend from './ReportTrend.vue'
import { change, channelLabel, formLabels, metric, pageFilters, periodLength, reportPeriod, useAnalyticsReport } from './report'

const { title, icon } = dashboardReports.acquisition

const { report, directory, filters, loading, error, invalidLink, changeFilters, resetFilters, retry } =
  useAnalyticsReport({ name: 'acquisition', load: api.analytics.acquisition })

const definitions = [
  { key: 'sessions', label: 'Sessions' },
  { key: 'submissions', label: 'Received submissions' },
  { key: 'completions', label: 'GA4 completions' },
  { key: 'contactClicks', label: 'Contact clicks' },
] as const satisfies readonly { key: keyof AcquisitionMetrics; label: string }[]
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
  ? 'No Google Analytics data for these dates.'
  : 'No traffic matches these filters.')
const metrics = computed(() => {
  const data = report.value
  if (!data) return []
  return definitions.map(({ key, label }) => {
    const received = key === 'submissions'
    const available = received ? submissionsAvailable.value : data.ga4Coverage.current > 0
    const comparable = received ? submissionsAvailable.value : ga4Comparable.value
    const difference = data.totals.current[key] - data.totals.previous[key]
    return {
      label,
      value: metric(available ? data.totals.current[key] : null),
      detail: available && comparable ? change(difference) : undefined,
    }
  })
})
const breakdown = ref<string>()
const breakdowns = computed(() => [
  { value: 'channels', label: 'Channels' },
  { value: 'landing', label: 'Landing pages' },
  { value: 'submissions', label: 'Submissions' },
  { value: 'completions', label: 'GA4 completions' },
  ...(report.value?.observedProjects?.length ? [{ value: 'projects', label: 'GA4 project inquiries' }] : []),
])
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
  <section class="grid min-w-0 content-start gap-5 pb-4 sm:gap-6">
    <ReportHeading :title="title" :icon="icon">
      <ReportFilters :filters="filters" :directory="directory" :channel-options="directory?.channelOptions ?? []" :change="changeFilters" @reset="resetFilters" />
    </ReportHeading>
    <ReportNotice v-if="loading || invalidLink || error" :loading="loading" :invalid-link="invalidLink" :failed="!!error" @reset="resetFilters" @retry="retry" />
    <template v-if="report">
      <section aria-label="Acquisition metrics" class="min-w-0">
        <p v-if="ga4Comparable || submissionsAvailable" class="mb-1 text-right text-xs leading-5 text-on-surface-variant">
          vs. {{ reportPeriod(report.comparisonPeriod) }}
        </p>
        <ReportMetrics :metrics="metrics" />
      </section>

      <ReportTrend
        v-if="(report.totals.current.submissions || report.totals.current.completions) && trend.length > 1"
        title="Daily form activity"
        :series="['Received submissions', 'GA4 completions']"
        :days="trend"
      />

      <ReportBreakdown
        v-model="breakdown"
        v-slot="{ active }"
        :options="breakdowns"
        :initial="report.ga4Coverage.current ? 'channels' : 'submissions'"
        label="Acquisition breakdown"
      >
        <ReportTable
          v-if="active === 'submissions'"
          title="Received submissions"
          note="Saved forms across all channels, including visits without analytics consent."
          :columns="['Form', 'Submission page', 'Requested project', 'Received']"
          :dimensions="3"
          :rows="report.submissions"
          :row-key="row => JSON.stringify([row.form, row.page && pageKey(row.page), row.project])"
          :empty="submissionsAvailable ? 'No submissions match these filters.' : 'Submission data is unavailable.'"
        >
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
          v-else-if="active === 'channels'"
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
          v-else-if="active === 'landing'"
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
          v-else-if="active === 'completions'"
          title="Observed completions"
          :columns="['Form', 'Channel', 'Session landing page', 'Completions']"
          :dimensions="3"
          :rows="report.outcomes"
          :row-key="row => JSON.stringify([row.form, row.channel, pageKey(row.page)])"
          :empty="report.ga4Coverage.current ? 'No GA4 completions match these filters.' : ga4Empty"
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
          v-else-if="report.observedProjects?.length"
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
      </ReportBreakdown>
      <ReportDiagnostic :source="report.sources.ga4" title="Google Analytics" />
    </template>
  </section>
</template>
