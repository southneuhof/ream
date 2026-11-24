<script setup lang="ts" generic="T">
import { computed, ref, watch } from 'vue'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'

const props = defineProps<{
  title: string
  note?: string
  columns: readonly string[]
  dimensions?: number
  rows: readonly T[]
  rowKey: (row: T) => string
  empty: string
}>()
defineSlots<{
  row(props: { row: T }): unknown
}>()

const limit = 10
const offset = ref(0)
const visible = computed(() => props.rows.slice(offset.value, offset.value + limit))
watch(() => props.rows, () => { offset.value = 0 })
</script>

<template>
  <section class="min-w-0">
    <p v-if="note" class="py-2 text-xs text-on-surface-variant">{{ note }}</p>
    <div v-if="rows.length" class="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary" tabindex="0" role="region" :aria-label="title">
      <table class="report-table w-full text-sm">
        <thead class="text-xs text-on-surface-variant">
          <tr>
            <th v-for="(column, index) in columns" :key="column" :class="{ 'report-number': index >= (dimensions ?? 1) }" scope="col">{{ column }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in visible" :key="rowKey(row)">
            <slot name="row" :row="row" />
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="py-5 text-sm text-on-surface-variant">{{ empty }}</p>
    <footer v-if="rows.length > limit" class="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant py-2 text-xs text-on-surface-variant">
      <p aria-live="polite">{{ offset + 1 }} to {{ Math.min(offset + limit, rows.length) }} of {{ rows.length }}</p>
      <div class="flex gap-1">
        <Button type="button" kind="icon" variant="standard" :aria-label="'Previous ' + title.toLowerCase()" :disabled="offset === 0" @click="offset -= limit">
          <template #icon><Icon name="arrow-left-s" /></template>
        </Button>
        <Button type="button" kind="icon" variant="standard" :aria-label="'Next ' + title.toLowerCase()" :disabled="offset + limit >= rows.length" @click="offset += limit">
          <template #icon><Icon name="arrow-right-s" /></template>
        </Button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.report-table :deep(th),
.report-table :deep(td) {
  @apply border-b border-outline-variant px-3 py-2.5 text-left align-middle sm:px-4;
}

.report-table :deep(th) {
  @apply whitespace-nowrap font-medium;
}

.report-table :deep(tbody tr:hover),
.report-table :deep(tbody tr:focus-within) {
  @apply bg-surface-container-low;
}

.report-table :deep(.report-number) {
  @apply whitespace-nowrap text-right tabular-nums;
}
</style>
