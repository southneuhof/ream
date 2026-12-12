<script setup lang="ts">
import { computed } from 'vue'
import { ViewTabs, type ViewTabsItem } from '@southneuhof/loom'

const props = defineProps<{ options: readonly ViewTabsItem[]; initial: string; label: string }>()
const selected = defineModel<string>()
defineSlots<{
  default(props: { active: string }): unknown
  actions?(props: { active: string }): unknown
}>()

const active = computed(() => props.options.find(item => item.value === selected.value)?.value ?? props.initial)
</script>

<template>
  <section class="report-breakdown min-w-0" :aria-label="label">
    <div class="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <ViewTabs
        :items="options"
        :label="label"
        :model-value="active"
        variant="tonal"
        @update:model-value="selected = $event"
      />
      <slot name="actions" :active="active" />
    </div>
    <slot :active="active" />
  </section>
</template>

<style scoped>
@reference "../../assets/main.css";

.report-breakdown :deep([role='tablist']) {
  @apply flex-wrap;
}
</style>
