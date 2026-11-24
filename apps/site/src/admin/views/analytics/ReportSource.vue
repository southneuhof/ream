<script setup lang="ts">
import { computed } from 'vue'
import type { AnalyticsSourceStatus } from '@carta/contracts'
import { reportDate, reportPeriod } from './report'

const props = defineProps<{
  source: AnalyticsSourceStatus
  title: string
  coverage?: { imported: number; days: number }
  live?: boolean
}>()

const status = {
  ready: { label: 'Connected', color: 'text-success' },
  empty: { label: 'Connected, no data', color: 'text-on-surface-variant' },
  pending: { label: 'Awaiting first import', color: 'text-on-surface-variant' },
  unconfigured: { label: 'Setup required', color: 'text-warning' },
  denied: { label: 'Access denied', color: 'text-warning' },
  unavailable: { label: 'Refresh failed', color: 'text-error' },
} satisfies Record<AnalyticsSourceStatus['state'], { label: string; color: string }>

const current = computed(() => status[props.source.state])
const timestamp = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
})
const dates = computed(() => {
  const { firstAvailableDate, lastAvailableDate } = props.source
  if (!lastAvailableDate) return ''
  return firstAvailableDate && firstAvailableDate !== lastAvailableDate
    ? reportPeriod({ startDate: firstAvailableDate, endDate: lastAvailableDate })
    : reportDate(lastAvailableDate)
})
</script>

<template>
  <div class="min-w-0 rounded-xl border border-outline-variant px-4 py-3">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 class="text-sm font-semibold">{{ title }}</h2>
      <p class="flex items-center gap-1.5 text-xs font-medium" :class="current.color">
        <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
        {{ current.label }}
      </p>
    </div>
    <div v-if="dates || source.lastSuccessAt" class="mt-1 flex flex-wrap items-baseline gap-x-3 text-xs text-on-surface-variant">
      <p v-if="dates">
        {{ source.state === 'denied' || source.state === 'unavailable' ? 'Last available data' : 'Available data' }}
        <span class="font-medium">{{ dates }}</span>
      </p>
      <p v-if="source.lastSuccessAt">
        {{ live ? 'Last checked' : 'Last successful import' }}
        <time :datetime="source.lastSuccessAt">{{ timestamp.format(new Date(source.lastSuccessAt)) }} UTC</time>
      </p>
    </div>
    <p v-if="source.timezone || coverage" class="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs text-on-surface-variant">
      <span v-if="source.timezone">{{ source.timezone }}</span>
      <span v-if="coverage">{{ coverage.imported }} of {{ coverage.days }} selected dates imported</span>
    </p>
    <p v-if="source.projectDimension === 'unavailable'" class="mt-1 text-xs text-warning">Google could not refresh the requested-project breakdown. Previously imported project counts may be out of date.</p>
    <p v-else-if="source.projectDimension === 'unsupported'" class="mt-1 text-xs text-warning">The configured GA4 property does not support the requested-project breakdown.</p>
    <p v-if="source.limited" class="mt-1 text-xs text-warning">The provider limited the data in this report.</p>
  </div>
</template>
