<script setup lang="ts">
import { computed } from 'vue'
import { metric, reportDate } from './report'

const props = defineProps<{
  title: string
  days: readonly { date: string; values: readonly (number | null)[] }[]
  series: readonly string[]
}>()
const shades = ['bg-primary', 'bg-tertiary']
const maximum = computed(() => {
  const peak = Math.max(1, ...props.days.flatMap(day => day.values.map(value => value ?? 0)))
  const magnitude = 10 ** Math.floor(Math.log10(peak))
  const top = Math.ceil(peak / magnitude) * magnitude
  return top === 1 ? top : top + top % 2
})
const midpoint = computed(() => maximum.value > 1 ? maximum.value / 2 : null)
const missing = computed(() => props.days.some(day => day.values.includes(null)))
const first = computed(() => props.days[0]?.date)
const last = computed(() => props.days.at(-1)?.date)
const shortRange = computed(() => props.days.length <= 4)
const axisDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function dailyValues(day: (typeof props.days)[number]) {
  return day.values.map((value, index) => `${props.series[index]} ${value === null ? 'unavailable' : metric(value)}`).join(' · ')
}
</script>

<template>
  <figure v-if="first && last" class="min-w-0">
    <figcaption class="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5">
      <h2 class="text-sm font-semibold">{{ title }}</h2>
      <ul v-if="series.length > 1 || missing" class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
        <li v-for="(label, index) in (series.length > 1 ? series : [])" :key="label" class="flex items-center gap-1.5">
          <span :class="shades[index]" class="size-2 rounded-sm" aria-hidden="true" />{{ label }}
        </li>
        <li v-if="missing" class="flex items-center gap-1.5">
          <span class="size-2 rounded-sm border border-dashed border-outline" aria-hidden="true" />Missing data
        </li>
      </ul>
    </figcaption>
    <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1.5 sm:gap-x-3" aria-hidden="true">
      <div class="flex flex-col justify-between text-right text-xs tabular-nums text-on-surface-variant">
        <span>{{ metric(maximum) }}</span>
        <span v-if="midpoint !== null">{{ metric(midpoint) }}</span>
        <span>0</span>
      </div>
      <div class="relative isolate flex h-28 min-w-0 border-y border-outline-variant sm:h-32" :class="{ 'gap-0.5': days.length <= 62 }">
        <div v-if="midpoint !== null" class="pointer-events-none absolute inset-x-0 bottom-1/2 -z-10 border-t border-dashed border-outline-variant" />
        <div
          v-for="day in days"
          :key="day.date"
          :title="reportDate(day.date) + ' · ' + dailyValues(day)"
          class="flex h-full min-w-0 flex-1 items-end justify-center hover:bg-surface-container-low"
          :class="{ 'gap-0.5': days.length <= 30 }"
        >
          <div
            v-for="(value, index) in day.values"
            :key="index"
            class="min-w-0 max-w-12 flex-1 rounded-t-sm"
            :class="value === null ? 'h-1.5 border border-dashed border-outline' : shades[index]"
            :style="value === null ? undefined : { height: value / maximum * 100 + '%' }"
          />
        </div>
      </div>
      <div v-if="shortRange" class="col-start-2 flex gap-0.5 text-xs text-on-surface-variant">
        <time v-for="day in days" :key="day.date" :datetime="day.date" class="min-w-0 flex-1 text-center">
          {{ axisDate.format(new Date(day.date)) }}
        </time>
      </div>
      <p v-else class="col-start-2 flex justify-between gap-2 text-xs text-on-surface-variant">
        <time :datetime="first">{{ axisDate.format(new Date(first)) }}</time>
        <time :datetime="last">{{ axisDate.format(new Date(last)) }}</time>
      </p>
    </div>
    <ul class="sr-only">
      <li v-for="day in days" :key="day.date">{{ reportDate(day.date) }}. {{ dailyValues(day) }}.</li>
    </ul>
  </figure>
</template>
