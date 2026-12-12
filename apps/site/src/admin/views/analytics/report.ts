import { computed, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLoader } from '@southneuhof/loom'
import {
  acquisitionReportQuery,
  type AcquisitionReport,
  type AcquisitionReportQuery,
  type AnalyticsPage,
  type SearchReport,
  type SearchReportQuery,
} from '@carta/contracts'

type Period = SearchReport['period']
type ReportDirectory = Pick<SearchReport, 'period' | 'locales' | 'pageOptions'>

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })
const numberFormats = {
  count: new Intl.NumberFormat('en'),
  decimal: new Intl.NumberFormat('en', { maximumFractionDigits: 1 }),
  percent: new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 }),
}
const signedNumber = new Intl.NumberFormat('en', { signDisplay: 'exceptZero', maximumFractionDigits: 1 })

export const formLabels = {
  contact: 'Contact',
  'project-inquiry': 'Project inquiry',
  'document-request': 'Document request',
} satisfies Record<AcquisitionReport['submissions'][number]['form'], string>

export function reportDate(date: string) {
  return dateFormat.format(new Date(date))
}

export function reportPeriod(period: Period) {
  return dateFormat.formatRange(new Date(period.startDate), new Date(period.endDate))
}

export function periodLength(period: Period) {
  return (Date.parse(period.endDate) - Date.parse(period.startDate)) / 86_400_000 + 1
}

export const numericColumn = { align: 'end', class: 'tabular-nums' } as const

export function metric(value: number | null, style: keyof typeof numberFormats = 'count') {
  return value === null ? '—' : numberFormats[style].format(value)
}

export function change(value: number) {
  return value ? signedNumber.format(value) : '0'
}

export function channelLabel(channel: string | null) {
  return !channel || channel === '(not set)' ? 'Unattributed' : channel
}

export function pageFilters(query: SearchReportQuery, page: AnalyticsPage): SearchReportQuery {
  return {
    startDate: query.startDate,
    endDate: query.endDate,
    locale: page.locale ?? undefined,
    pageId: page.id ?? undefined,
    pageUrl: page.id ? undefined : page.url,
  }
}

export function sharedFilters(query: AcquisitionReportQuery): SearchReportQuery {
  const { startDate, endDate, locale, pageId, pageUrl } = query
  return { startDate, endDate, locale, pageId, pageUrl }
}

export function useAnalyticsReport<T extends ReportDirectory>({
  name,
  load,
}: {
  name: 'search' | 'acquisition'
  load: (query: AcquisitionReportQuery, signal?: AbortSignal) => Promise<T>
}) {
  const route = useRoute()
  const router = useRouter()
  const parsed = computed(() => acquisitionReportQuery.safeParse({
    startDate: route.query.startDate,
    endDate: route.query.endDate,
    pageId: route.query.pageId,
    pageUrl: route.query.pageUrl,
    locale: route.query.locale,
    channel: name === 'acquisition' ? route.query.channel : undefined,
    form: name === 'acquisition' ? route.query.form : undefined,
  }))
  const filters = computed(() => parsed.value.data ?? {})
  const { data: report, loading, error, refresh } = useLoader<{ query: AcquisitionReportQuery; signal?: AbortSignal }, T>({
    key: () => ['carta', 'analytics', name, filters.value],
    context: () => ({ query: filters.value }),
    enabled: () => parsed.value.success,
    load: ({ query, signal }) => load(query, signal),
  })
  const directory = shallowRef<T>()
  watch(report, value => {
    if (value) directory.value = value
  }, { immediate: true })

  const invalidLink = computed(() => !parsed.value.success)

  function changeFilters(input: AcquisitionReportQuery) {
    const next = acquisitionReportQuery.safeParse(input)
    if (!next.success) return next.error.issues[0]?.message ?? 'Check the report filters.'
    void router.push({ query: next.data })
  }

  function resetFilters() {
    void router.push({ query: {} })
  }

  function retry() {
    void refresh().catch(() => {})
  }

  return { report, directory, filters, loading, error, invalidLink, changeFilters, resetFilters, retry }
}
