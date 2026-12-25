<script setup lang="ts" generic="TQuery extends object = Record<string, unknown>, TInput extends object = Partial<TQuery>, TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TOutput extends Partial<TQuery> = Partial<TQuery>">
import { computed, ref } from 'vue'
import { Button, IconButton, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import type { QueryValues } from '../../query/client'
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import Icon from '../base/Icon.vue'
import FormRendering from '../core/FormRendering.vue'
import type { ListFilters } from './contracts'
import { useListFilters } from './useListFilters'

type FormProps = Parameters<typeof FormRendering<TInput, TKeys>>[0]
const props = defineProps<{
  filters?: ListFilters<TQuery, TInput, TContext, TOutput>
  query?: Readonly<TQuery>
  session?: FormProps['session']
  sections?: FormProps['sections']
  context?: TContext
  excludeKeys?: readonly string[]
  activeCount?: number
  label?: string
  resetLabel?: string
  apply?: () => Promise<boolean> | boolean | void
}>()
const emit = defineEmits<{ reset: []; apply: []; 'update:query': [query: QueryValues] }>()
const open = ref(false)
const ui = useFrameworkUiDefaults()
const currentQuery = computed<QueryValues>(() => (props.query ?? {}) as QueryValues)
const filterContext = computed(() => ({ context: props.context }))
const ownedFilters = useListFilters<TQuery, TInput, TContext, TOutput>(
  () => (props.session ? undefined : props.filters),
  filterContext,
  currentQuery,
  next => emit('update:query', next),
)
const activeSession = computed(() => (props.session ?? ownedFilters.session) as FormProps['session'])
const resolvedSections = computed(() => props.sections ?? props.filters?.sections)
const resolvedExcludeKeys = computed(() => props.excludeKeys ?? props.filters?.inlineKeys)
const resolvedActiveCount = computed(() => props.activeCount ?? (!props.session && props.filters ? ownedFilters.activeCount.value : 0))
const resolvedLabel = computed(() => props.label ?? props.filters?.label ?? 'Filter')
const resolvedResetLabel = computed(() => props.resetLabel ?? props.filters?.resetLabel)
const applyFilters = async () => {
  if (props.apply) {
    if ((await props.apply()) !== false) open.value = false
    return
  }
  if (!props.session && props.filters) {
    if ((await ownedFilters.apply(true)) !== false) open.value = false
    emit('apply')
    return
  }
  emit('apply')
  open.value = false
}
const resetFilters = async () => {
  if (!props.session && props.filters) await ownedFilters.reset(true)
  emit('reset')
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <IconButton :variant="resolvedActiveCount ? 'tonal' : 'standard'" :ariaLabel="resolvedLabel"><Icon name="filter" /></IconButton>
    </PopoverTrigger>
    <PopoverContent
      align="start" :side-offset="4" :collision-padding="8" :preserve-outside-interaction="getOutsideInteractionSelectors()"
      v-bind="{ 'aria-label': resolvedLabel }" class="flex max-h-[var(--m3-popup-available-height)] w-[min(27rem,calc(100vw-1rem))] flex-col overflow-hidden bg-surface-bright p-0"
    >
      <div class="flex shrink-0 items-center gap-2.5 border-b border-outline-variant px-5 py-3.5">
        <h2 class="text-lg font-medium">{{ resolvedLabel }}</h2>
        <span v-if="resolvedActiveCount" role="status" class="text-sm text-on-surface-variant">{{ ui.activeFiltersLabel(resolvedActiveCount) }}</span>
      </div>
      <div class="filter-fields min-h-0 overflow-y-auto overscroll-contain px-4 py-1.5 sm:px-5">
        <slot>
          <FormRendering v-if="activeSession" :session="activeSession" :sections="resolvedSections" :context="context" :exclude-keys="resolvedExcludeKeys" />
        </slot>
      </div>
      <div class="flex shrink-0 items-center justify-between gap-2 border-t border-outline-variant py-3 pr-4 pl-2">
        <Button type="button" variant="text" @click="resetFilters">{{ resolvedResetLabel ?? ui.resetFilterLabel }}</Button>
        <Button type="button" @click="applyFilters">{{ ui.applyFiltersLabel }}</Button>
      </div>
    </PopoverContent>
  </Popover>
</template>

<style scoped>
.filter-fields :deep(.grid:has(> .is-form-field)) { row-gap: 0; }
.filter-fields :deep(.is-form-field) { padding-block: 0.5rem; }
.filter-fields :deep(.is-form-field + .is-form-field) { border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent); }
.filter-fields :deep([data-slot="date-picker"] input) { width: 100%; }
</style>
