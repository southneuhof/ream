<script setup lang="ts">
defineProps<{
  cards: readonly {
    label: string
    value: string
    detail: string
    tone?: 'positive' | 'negative'
  }[]
}>()

const tone = { positive: 'text-success', negative: 'text-error' }
</script>

<template>
  <dl class="grid grid-cols-2 gap-3 xl:grid-cols-4">
    <div v-for="card in cards" :key="card.label" class="min-w-0 rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3.5 sm:p-5">
      <dt class="text-xs font-semibold text-on-surface-variant sm:text-sm">{{ card.label }}</dt>
      <dd class="mt-1.5 break-words text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{{ card.value }}</dd>
      <dd
        class="mt-1.5 text-xs"
        :class="card.tone ? tone[card.tone] : 'text-on-surface-variant'"
      >{{ card.detail }}</dd>
    </div>
  </dl>
</template>
