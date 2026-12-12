<script setup lang="ts" generic="TInput extends object, TKeys extends string">
import { Button, IconButton, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'
import { ref } from 'vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import Icon from '../base/Icon.vue'
import FormRendering from '../core/FormRendering.vue'

type FormProps = Parameters<typeof FormRendering<TInput, TKeys>>[0]

const props = withDefaults(defineProps<{
  session?: FormProps['session']
  sections?: FormProps['sections']
  context?: FormProps['context']
  excludeKeys?: readonly string[]
  activeCount: number
  label?: string
  resetLabel?: string
  apply: () => Promise<boolean>
}>(), { label: 'Filter' })

const emit = defineEmits<{ reset: [] }>()
const open = ref(false)
const uiDefaults = useFrameworkUiDefaults()

async function applyFilters() {
  if (await props.apply()) open.value = false
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <IconButton :variant="activeCount ? 'tonal' : 'standard'" :ariaLabel="label">
        <Icon name="filter" />
      </IconButton>
    </PopoverTrigger>
    <PopoverContent
      align="start" :side-offset="4" :collision-padding="8" :preserve-outside-interaction="getOutsideInteractionSelectors()"
      v-bind="{ 'aria-label': label }"
      class="flex max-h-[var(--m3-popup-available-height)] w-[min(27rem,calc(100vw-1rem))] flex-col overflow-hidden bg-surface-bright p-0"
    >
      <div class="flex shrink-0 items-center gap-2.5 border-b border-outline-variant px-5 py-3.5">
        <h2 class="text-lg font-medium">{{ label }}</h2>
        <span v-if="activeCount" role="status" class="text-sm text-on-surface-variant">{{ uiDefaults.activeFiltersLabel(activeCount) }}</span>
      </div>
      <div class="filter-fields min-h-0 overflow-y-auto overscroll-contain px-4 py-1.5 sm:px-5">
        <FormRendering v-if="session" :session="session" :sections="sections" :context="context" :exclude-keys="excludeKeys" />
      </div>
      <div class="flex shrink-0 items-center justify-between gap-2 border-t border-outline-variant py-3 pr-4 pl-2">
        <Button type="button" variant="text" @click="emit('reset')">{{ resetLabel ?? uiDefaults.resetFilterLabel }}</Button>
        <Button type="button" @click="applyFilters">{{ uiDefaults.applyFiltersLabel }}</Button>
      </div>
    </PopoverContent>
  </Popover>
</template>

<style scoped>
.filter-fields :deep(.grid:has(> .is-form-field)) {
  row-gap: 0;
}

.filter-fields :deep(.is-form-field) {
  padding-block: 0.5rem;
}

.filter-fields :deep(.is-form-field + .is-form-field) {
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent);
}

.filter-fields :deep([data-slot="date-picker"] input) {
  width: 100%;
}

.filter-fields :deep(.is-form-field > div:has(> [data-slot="radio-group"])) {
  container-type: inline-size;
  gap: 0.125rem;
}

.filter-fields :deep([data-slot="radio-group"]) {
  gap: 0 0.5rem;
  margin-inline: -0.625rem;
}

.filter-fields :deep([data-slot="radio-group-field"]) {
  width: auto;
  gap: 0.125rem;
  min-width: 0;
}

.filter-fields :deep([data-slot="radio-group-label"]) {
  display: flex;
  align-items: center;
  align-self: stretch;
  flex: 1;
  font-size: 0.875rem;
  line-height: 1.25rem;
  letter-spacing: normal;
  overflow-wrap: anywhere;
}

@container (min-width: 17rem) {
  .filter-fields :deep([data-slot="radio-group"][data-orientation="horizontal"]) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@container (min-width: 20rem) {
  .filter-fields :deep([data-slot="radio-group"][data-orientation="horizontal"]:has(> :nth-child(3):last-child)) {
    grid-template-columns: repeat(3, auto);
  }
}

@media (pointer: fine) {
  .filter-fields :deep([data-slot="radio-group-item"]) {
    width: 2.25rem;
    height: 2.25rem;
  }

  .filter-fields :deep([data-slot="radio-group-item"]::after) {
    min-width: 100%;
    min-height: 100%;
  }
}

@media (pointer: coarse) {
  .filter-fields :deep([data-slot="radio-group-field"]) {
    min-height: 3rem;
  }
}
</style>
