<script setup lang="ts">
import { computed } from 'vue'
import { metric, reportDate } from './report'

const props = defineProps<{
  title: string
  days: readonly { date: string; values: readonly (number | null)[] }[]
  series: readonly string[]
}>()
const shades = ['bg-primary', 'bg-tertiary']
const maximum = computed(() => Math.max(1, ...props.days.flatMap(day => day.values.map(value => value ?? 0))))
const missing = computed(() => props.days.some(day => day.values.includes(null)))
const first = computed(() => props.days[0]?.date)
const last = computed(() => props.days.at(-1)?.date)

function dailyValues(day: (typeof props.days)[number]) {
  return day.values.map((value, index) => `${props.series[index]} ${value === null ? 'unavailable' : metric(value)}`).join(' · ')
}
</script>

<template>
  <figure v-if="first && last" class="min-w-0 rounded-2xl border border-outline-variant px-4 py-4 sm:px-5">
    <figcaption class="pb-4">
      <h2 class="text-base font-semibold">{{ title }}</h2>
      <ul v-if="series.length > 1 || missing" class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-on-surface-variant">
        <li v-for="(label, index) in series" :key="label" class="flex items-center gap-1.5">
          <span :class="shades[index]" class="size-2 rounded-sm" aria-hidden="true" />{{ label }}
        </li>
        <li v-if="missing" class="flex items-center gap-1.5">
          <span class="size-2 rounded-sm border border-dashed border-outline" aria-hidden="true" />No imported data
        </li>
      </ul>
    </figcaption>
    <div class="flex gap-2" aria-hidden="true">
      <div class="flex flex-col justify-between text-xs tabular-nums text-on-surface-variant">
        <span>{{ metric(maximum) }}</span>
        <span>0</span>
      </div>
      <div class="flex h-24 min-w-0 flex-1 border-y border-outline-variant" :class="{ 'gap-px': days.length <= 90 }">
        <div
          v-for="day in days"
          :key="day.date"
          :title="reportDate(day.date) + ' · ' + dailyValues(day)"
          class="flex h-full min-w-0 flex-1 items-end justify-center"
          :class="{ 'gap-0.5': days.length <= 30 }"
        >
          <div
            v-for="(value, index) in day.values"
            :key="index"
            class="min-w-0 max-w-12 flex-1 rounded-t-sm"
            :class="value === null ? 'h-1.5 border border-dashed border-outline' : shades[index]"
            :style="value === null ? undefined : { height: 'max(1px, ' + value / maximum * 100 + '%)' }"
          />
        </div>
      </div>
    </div>
    <p class="mt-2 flex justify-between gap-2 text-xs text-on-surface-variant">
      <time :datetime="first">{{ reportDate(first) }}</time>
      <time :datetime="last">{{ reportDate(last) }}</time>
    </p>
    <ul class="sr-only">
      <li v-for="day in days" :key="day.date">{{ reportDate(day.date) }}. {{ dailyValues(day) }}.</li>
    </ul>
  </figure>
</template>
