<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { AcquisitionMetrics, AcquisitionReport, AnalyticsPage } from '@carta/contracts'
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
import { change, channelLabel, formLabels, metric, numericColumn, pageFilters, periodLength, reportPeriod, useAnalyticsReport } from './report'

const { title, icon } = dashboardReports.acquisition

const { report, directory, filters, loading, error, invalidLink, changeFilters, resetFilters, retry } =
  useAnalyticsReport({ name: 'acquisition', load: api.analytics.acquisition })

const definitions = [
  { key: 'sessions', label: 'Sessions' },
  { key: 'submissions', label: 'Received submissions' },
  { key: 'completions', label: 'GA4 completions' },
  { key: 'contactClicks', label: 'Contact clicks' },
] as const satisfies readonly { key: keyof AcquisitionMetrics; label: string }[]
type Traffic = { current: AcquisitionMetrics }
type Submission = AcquisitionReport['submissions'][number]

const trafficMetrics = {
  sessions: { label: 'Sessions', ...numericColumn, read: (row: Traffic) => metric(row.current.sessions) },
  completions: { label: 'Observed completions', ...numericColumn, read: (row: Traffic) => metric(row.current.completions) },
  contactClicks: { label: 'Contact clicks', ...numericColumn, read: (row: Traffic) => metric(row.current.contactClicks) },
}
const form = { label: 'Form', class: 'font-medium', read: (row: { form: keyof typeof formLabels }) => formLabels[row.form] }
const channel = { label: 'Channel' }
const landingPage = { label: 'Landing page', read: (row: { page: AnalyticsPage | null }) => row.page?.url }
const project = {
  label: 'Requested project',
  read: (row: Pick<Submission, 'projectTitle' | 'project'>) => row.projectTitle ?? row.project ?? '—',
}
const completionColumns = {
  channel,
  page: { ...landingPage, label: 'Session landing page' },
  count: { label: 'Completions', ...numericColumn, read: (row: { count: number }) => metric(row.count) },
}
const submissionColumns = {
  form,
  page: { ...landingPage, label: 'Submission page' },
  project,
  count: { ...completionColumns.count, label: 'Received' },
}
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
          :columns="submissionColumns"
          :rows="report.submissions"
          :row-key="row => JSON.stringify([row.form, row.page && pageKey(row.page), row.project])"
          :empty="submissionsAvailable ? 'No submissions match these filters.' : 'Submission data is unavailable.'"
        >
          <template #cell:page="{ record }">
            <ReportPage v-if="record.page" :page="record.page" :language="language(record.page)" />
            <span v-else class="text-on-surface-variant">Unattributed</span>
          </template>
        </ReportTable>

        <ReportTable
          v-else-if="active === 'channels'"
          title="Traffic by channel"
          :columns="{ channel, ...trafficMetrics }"
          :rows="channels"
          :row-key="row => row.channel ?? '(not set)'"
          :empty="ga4Empty"
        >
          <template #cell:channel="{ record }">
            <RouterLink :to="channelRoute(record.channel)" :class="drilldownClass">{{ channelLabel(record.channel) }}</RouterLink>
          </template>
        </ReportTable>
        <ReportTable
          v-else-if="active === 'landing'"
          title="Traffic by landing page"
          :columns="{ page: landingPage, ...trafficMetrics }"
          :rows="landingPages"
          :row-key="row => pageKey(row.page)"
          :empty="ga4Empty"
        >
          <template #cell:page="{ record }">
            <ReportPage :page="record.page" :language="language(record.page)" :drilldown="landingRoute(record.page)" />
          </template>
        </ReportTable>
        <ReportTable
          v-else-if="active === 'completions'"
          title="Observed completions"
          :columns="{ form, ...completionColumns }"
          :rows="report.outcomes"
          :row-key="row => JSON.stringify([row.form, row.channel, pageKey(row.page)])"
          :empty="report.ga4Coverage.current ? 'No GA4 completions match these filters.' : ga4Empty"
        >
          <template #cell:channel="{ record }">
            <RouterLink :to="channelRoute(record.channel)" :class="drilldownClass">{{ channelLabel(record.channel) }}</RouterLink>
          </template>
          <template #cell:page="{ record }">
            <ReportPage :page="record.page" :language="language(record.page)" :drilldown="landingRoute(record.page)" />
          </template>
        </ReportTable>
        <ReportTable
          v-else-if="report.observedProjects?.length"
          title="Observed project inquiries"
          :columns="{ project: { ...project, class: 'font-medium' }, ...completionColumns }"
          :rows="report.observedProjects"
          :row-key="row => JSON.stringify([row.project, row.channel, pageKey(row.page)])"
          empty="No projects were attributed to observed inquiries."
        >
          <template #cell:channel="{ record }">
            <RouterLink :to="channelRoute(record.channel)" :class="drilldownClass">{{ channelLabel(record.channel) }}</RouterLink>
          </template>
          <template #cell:page="{ record }">
            <ReportPage :page="record.page" :language="language(record.page)" :drilldown="landingRoute(record.page)" />
          </template>
        </ReportTable>
      </ReportBreakdown>
      <ReportDiagnostic :source="report.sources.ga4" title="Google Analytics" />
    </template>
  </section>
</template>
