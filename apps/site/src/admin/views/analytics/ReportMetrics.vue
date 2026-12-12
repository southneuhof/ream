<script setup lang="ts">
defineProps<{
  metrics: readonly {
    label: string
    value: string
    detail?: string
    tone?: 'positive' | 'negative'
  }[]
}>()

const tone = { positive: 'text-success', negative: 'text-error' }
</script>

<template>
  <dl class="metric-rail grid grid-cols-2 border-y border-outline-variant sm:grid-cols-4">
    <div v-for="item in metrics" :key="item.label" class="min-w-0 border-outline-variant px-3 py-3 sm:px-4 sm:py-4">
      <dt class="text-xs font-medium text-on-surface-variant sm:text-sm">{{ item.label }}</dt>
      <dd class="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{{ item.value }}</dd>
      <dd v-if="item.detail" class="mt-0.5 text-xs tabular-nums" :class="item.tone ? tone[item.tone] : 'text-on-surface-variant'">{{ item.detail }}</dd>
    </div>
  </dl>
</template>

<style scoped>
@reference "../../assets/main.css";

.metric-rail > div:nth-child(even) {
  @apply border-l;
}
.metric-rail > div:nth-child(n+3) {
  @apply border-t sm:border-t-0;
}
.metric-rail > div + div {
  @apply sm:border-l;
}
</style>
