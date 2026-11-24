<script setup lang="ts">
import { computed } from 'vue'
import type { AnalyticsSourceStatus } from '@carta/contracts'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { reportDate } from './report'

const props = defineProps<{ source: AnalyticsSourceStatus; title: string }>()

const issue = computed(() => {
  switch (props.source.state) {
    case 'unconfigured': return 'Setup required'
    case 'denied': return 'Access denied'
    case 'unavailable': return 'Import failed'
    default:
      if (props.source.projectDimension === 'unavailable') return 'Project breakdown import failed'
      if (props.source.projectDimension === 'unsupported') return 'Project breakdown unsupported'
  }
})
</script>

<template>
  <details v-if="issue" class="justify-self-end text-xs text-on-surface-variant">
    <summary class="cursor-pointer rounded-sm px-1 py-1 text-sm hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary">
      <span class="inline-flex items-center gap-1.5 font-medium">
        <Icon name="alert" class="size-4 text-warning" aria-hidden="true" />
        {{ title }} <span class="font-normal">· {{ issue }}</span>
      </span>
    </summary>
    <p v-if="source.lastAvailableDate" class="px-1 py-1">Data through {{ reportDate(source.lastAvailableDate) }}</p>
    <p v-else-if="source.state === 'unconfigured'" class="px-1 py-1">Connect {{ title }} to import reports.</p>
    <p v-else-if="source.state === 'denied'" class="px-1 py-1">Check the reporting account’s access.</p>
    <p v-else-if="source.state === 'unavailable'" class="px-1 py-1">Check the latest import log.</p>
  </details>
</template>
