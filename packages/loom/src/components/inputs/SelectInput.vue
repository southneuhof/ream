<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { OptionReadSource } from './useOptionSource'
import type { OptionLoad } from '../../contracts/load'
import type { QueryNamespace } from '../../query/contracts'
import { hasOptionSelection, sameOptionKeys, sameOptionSourceContext, useOptionSelection, useOptionSource } from './useOptionSource'
import { commonProps } from './commonprops'
import type { SelectModelValue } from './selectInput.types'
import BaseInput from './BaseInput.vue'
import { useFieldAttrs } from './useFieldAttrs'
import {
  Button, IconButton,
  Combobox, ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxTrigger,
  Select, SelectContent, SelectItem, SelectTrigger,
} from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

defineOptions({ inheritAttrs: false })

const SearchCombobox = Combobox<string, boolean>

type Option = Record<string, unknown>
type SelectionContext = ReturnType<typeof readContext>
const props = defineProps({
  placeholder: String,
  data: Array as PropType<readonly Option[]>,
  load: Function as PropType<OptionLoad<Option>>,
  source: Object as PropType<OptionReadSource<Option>>,
  resource: String,
  namespace: String as PropType<QueryNamespace>,
  searchParameters: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  defaultToFirst: { type: Boolean, default: false },
  pick: { type: String, default: 'id' },
  view: { type: String, default: 'name' },
  multi: { type: Boolean, default: false },
  searchable: { type: Boolean, default: true },
  asWhole: { type: Boolean, default: false },
  transform: Object as PropType<Record<string, string>>,
  onSelect: Function as PropType<(selection: Option | Option[] | null) => void>,
  clearable: { type: Boolean, default: true },
  ...commonProps,
})
const modelValue = defineModel<SelectModelValue>()
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const uiDefaults = useFrameworkUiDefaults()
const resolvedPlaceholder = computed(() => props.placeholder ?? uiDefaults.selectPlaceholder)
const source = useOptionSource(props, (options) => transform(options).map((item) => keyOf(item)))
const { loading, error: sourceError } = source
const query = ref<string | null>(null)
const comboboxOpen = ref(false)
let suppressDefault = false
const isRecord = (value: unknown): value is Option => typeof value === 'object' && value !== null && !Array.isArray(value)
const identity = (value: unknown, pick = props.pick) => isRecord(value) ? value[pick] : value
const keyOf = (value: unknown) => {
  const id = identity(value)
  return id == null || id === '' ? undefined : String(id)
}
const itemLabel = (item: Option) => String(item[props.view] ?? '')

function transform(values: readonly Option[]) {
  const mapping = Object.entries(props.transform ?? {})
  return mapping.length ? values.map((value) => {
    const item = { ...value }
    for (const [from, to] of mapping) {
      item[to] = item[from]
      delete item[from]
    }
    return item
  }) : values
}

const data = computed(() => transform(source.options.value))
const keyedOptions = computed(() => data.value.flatMap((item) => {
  const key = keyOf(item)
  return key === undefined ? [] : [{ key, item }]
}))
const selected = computed(() => {
  const value = modelValue.value
  const keys = (Array.isArray(value) ? value : [value]).map(keyOf)
  return keyedOptions.value.filter(({ key }) => keys.includes(key))
})
const controlValue = computed(() => props.multi ? selected.value.map(({ key }) => key) : selected.value[0]?.key)
const displayValue = computed(() => {
  const items = props.multi ? selected.value : selected.value.slice(0, 1)
  const labels = items.slice(0, 2).map(({ item }) => itemLabel(item)).join(', ')
  return items.length > 2 ? `${labels}, +${items.length - 2} more` : labels
})
const inputValue = computed(() => query.value ?? (props.multi ? '' : displayValue.value))
const showClear = computed(() => !props.disabled && props.clearable && hasOptionSelection(modelValue.value))
const filteredData = computed(() => {
  const search = query.value?.toLowerCase()
  return search ? keyedOptions.value.filter(({ item }) => itemLabel(item).toLowerCase().includes(search)) : keyedOptions.value
})
const [DefineOptions, RenderOptions] = createReusableTemplate<{ searchable: boolean }>()
const [DefineClear, RenderClear] = createReusableTemplate<{ overlay?: boolean }>()

function readContext() {
  const sourceContext = source.externalContext.value
  return {
    source: sourceContext, pick: props.pick,
    keys: [props.pick, props.multi, props.asWhole, sourceContext.mode === 'load' && JSON.stringify(
      Object.entries(props.transform ?? {}).filter(([from, to]) => from === props.pick || to === props.pick),
    )],
  }
}
const { setModelValue, watchSelection } = useOptionSelection({
  model: modelValue, readContext,
  sameContext: (left, right) => sameOptionSourceContext(left.source, right.source) && sameOptionKeys(left.keys, right.keys),
  isStatic: (context) => context.source.mode === 'data',
  identify(value, { pick }: SelectionContext) {
    const items = Array.isArray(value) ? value : hasOptionSelection(value) ? [value] : []
    return [Array.isArray(value), ...items.flatMap((item) => [isRecord(item), identity(item, pick)])]
  },
  sameIdentity: sameOptionKeys,
})

const singleValue = (item: Option) => props.asWhole ? item : item[props.pick] as string | number
function commitSelection(selection: Option | Option[] | null) {
  if (props.disabled) return
  query.value = null
  suppressDefault = !hasOptionSelection(selection)
  setModelValue(!selection || Array.isArray(selection) ? selection : singleValue(selection))
  props.onSelect?.(selection)
  emit('validation:touch')
}
function handleControlValueChange(value: string | string[] | null | undefined) {
  const byKey = new Map(keyedOptions.value.map(({ key, item }) => [key, item]))
  commitSelection(Array.isArray(value) ? value.map((key) => byKey.get(key)).filter((item) => item !== undefined) : byKey.get(value ?? '') ?? null)
}
function clearStale(value: SelectModelValue) {
  suppressDefault = true
  setModelValue(value)
}
watchSelection(({ change, model }) => {
  if (change === 'model') suppressDefault = false
  if (change === 'stale') clearStale(props.multi ? [] : null)
  if (change !== 'static' || !hasOptionSelection(model)) return
  const keys = new Set(transform(props.data ?? []).map(keyOf))
  if (props.multi && Array.isArray(model)) {
    const remaining = model.filter((item) => keys.has(keyOf(item)))
    if (remaining.length !== model.length) clearStale(remaining)
  } else if (props.multi || Array.isArray(model) || !keys.has(keyOf(model))) clearStale(props.multi ? [] : null)
})
watch([data, loading], () => {
  if (suppressDefault || hasOptionSelection(modelValue.value)) return
  if (props.multi) setModelValue([])
  else if (!loading.value && props.defaultToFirst && data.value[0]) setModelValue(singleValue(data.value[0]))
}, { immediate: true })
</script>

<template>
  <DefineOptions v-slot="{ searchable }">
    <LoadingState v-if="loading" size="sm" />
    <div v-else-if="sourceError" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-error">
      <span>{{ sourceError.message }}</span>
      <Button type="button" variant="text" @click="source.refresh">{{ uiDefaults.retryLabel }}</Button>
    </div>
    <template v-else-if="(searchable ? filteredData : keyedOptions).length">
      <component
        :is="searchable ? ComboboxItem : SelectItem"
        v-for="{ key, item } in searchable ? filteredData : keyedOptions"
        :key="key"
        :value="key"
        @select="controlValue === key && commitSelection(item)"
      >{{ itemLabel(item) }}</component>
    </template>
    <component :is="searchable ? ComboboxEmpty : 'p'" v-else class="px-4 py-3 text-xs text-muted">
      {{ uiDefaults.emptyOptionsLabel }}
    </component>
  </DefineOptions>

  <DefineClear v-slot="{ overlay }">
    <IconButton
      v-if="showClear"
      variant="standard"
      type="button"
      :ariaLabel="uiDefaults.clearSelectionLabel"
      :class="overlay ? 'absolute end-1 top-1/2 -translate-y-1/2' : undefined"
      @click="commitSelection(props.multi ? [] : null)"
    >
      <Icon name="close" />
    </IconButton>
  </DefineClear>

  <BaseInput v-bind="fieldProps()" class="w-full min-w-0 max-w-full" v-slot="{ controlBindings }">
    <div v-if="!props.searchable" class="relative min-w-0">
      <Select :model-value="controlValue ?? ''" :multiple="props.multi" :disabled="props.disabled" @update:model-value="handleControlValueChange">
        <SelectTrigger
          v-bind="{ ...nativeAttrs(), ...controlBindings }"
          :error="Boolean(error)"
          :disabled="props.disabled"
          :placeholder="resolvedPlaceholder"
          :class="showClear ? 'pe-12' : undefined"
        >
          <span class="min-w-0 truncate" :class="{ 'text-muted': !displayValue }">{{ displayValue || resolvedPlaceholder }}</span>
          <template v-if="showClear" #trailing-icon><span /></template>
        </SelectTrigger>
        <SelectContent align="start" :side-offset="4" class="max-h-80 min-w-[var(--m3-trigger-width)]">
          <RenderOptions :searchable="false" />
        </SelectContent>
      </Select>
      <RenderClear :overlay="true" />
    </div>
    <SearchCombobox
      v-else
      :model-value="controlValue ?? null"
      :open="comboboxOpen"
      :multiple="props.multi"
      :disabled="props.disabled"
      :ignore-filter="true"
      :open-on-click="true"
      :reset-search-term-on-blur="false"
      :reset-search-term-on-select="false"
      @update:model-value="handleControlValueChange"
      @update:open="(open) => { comboboxOpen = Boolean(open); if (!open) query = null }"
    >
      <ComboboxAnchor :error="Boolean(error)" :disabled="props.disabled" class="pe-2">
        <ComboboxInput
          v-bind="{ ...nativeAttrs(), ...controlBindings, required: undefined, placeholder: (props.multi && displayValue) || resolvedPlaceholder }"
          :model-value="inputValue"
          :display-value="() => displayValue"
          :class="['truncate', props.multi && displayValue && 'placeholder:text-on-surface']"
          @update:model-value="(value) => { if (query !== null || value !== displayValue) query = value }"
          @keydown.enter="comboboxOpen && $event.preventDefault()"
        />
        <RenderClear />
        <ComboboxTrigger v-bind="{ type: 'button' }" />
      </ComboboxAnchor>
      <ComboboxContent align="start" :side-offset="4" class="max-h-80">
        <RenderOptions :searchable="true" />
      </ComboboxContent>
    </SearchCombobox>
  </BaseInput>
</template>
