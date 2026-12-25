<script setup lang="ts">
import { computed, ref, useAttrs, useId, watch, type PropType } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { resolveFieldState } from '@southneuhof/loom-m3-core/contracts'
import {
  Button, IconButton,
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxTrigger,
} from '@southneuhof/loom-m3-vue'
import { isRecord } from '../../contracts'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'
import { hasOptionSelection, optionProps, useOptionSelection, useOptionSource } from './useOptionSource'

defineOptions({ inheritAttrs: false })
const SearchCombobox = Combobox<string, boolean>
type Option = Record<string, unknown>
type SelectModelValue = Option[] | Option | string | number | null

const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  placeholder: String, defaultToFirst: Boolean, multi: Boolean, searchable: { type: Boolean, default: true },
  asWhole: Boolean, onSelect: Function as PropType<(selection: Option | Option[] | null) => void>,
  clearable: { type: Boolean, default: true }, ...optionProps, ...commonProps,
})
const modelValue = defineModel<SelectModelValue>()
const emit = defineEmits<TouchValidationEvents>()
const uiDefaults = useFrameworkUiDefaults()
const attrs = useAttrs()
const id = useId()
const labelId = `${id}-label`
const supportingId = `${id}-supporting`
const anchorContainer = ref<HTMLElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const labelText = computed(() => fieldLabel(props.label, props.required))
const resolvedPlaceholder = computed(() => props.placeholder ?? uiDefaults.selectPlaceholder)
const query = ref<string | null>(null)
const comboboxOpen = ref(false)
let suppressDefault = false

const identity = (value: unknown, pick = props.pick) => isRecord(value) ? value[pick] : value
const keyOf = (value: unknown) => { const id = identity(value); return id == null || id === '' ? undefined : String(id) }
const itemLabel = (item: Option) => String(item[props.view] ?? '')
const singleValue = (item: Option) => props.asWhole ? item : item[props.pick] as string | number

const source = useOptionSource(props, () => props.data?.map(keyOf) ?? [])
const { staticKeys, loading, error: sourceError } = source
const data = computed(() => props.data ?? source.options.value)
const keyedOptions = computed(() => data.value.flatMap((item) => { const key = keyOf(item); return key === undefined ? [] : [{ key, item }] }))
const selected = computed(() => {
  const keys = new Set((Array.isArray(modelValue.value) ? modelValue.value : [modelValue.value]).map(keyOf))
  return keyedOptions.value.filter(({ key }) => keys.has(key))
})
const byKey = computed(() => new Map(keyedOptions.value.map(({ key, item }) => [key, item])))
const controlValue = computed(() => props.multi ? selected.value.map(({ key }) => key) : selected.value[0]?.key)
const displayValue = computed(() => {
  const items = props.multi ? selected.value : selected.value.slice(0, 1)
  const labels = items.slice(0, 2).map(({ item }) => itemLabel(item)).join(', ')
  return items.length > 2 ? `${labels}, +${items.length - 2} more` : labels
})
const inputValue = computed(() => props.searchable ? query.value ?? (props.multi ? '' : displayValue.value) : displayValue.value)
const summaryPlaceholder = computed(() => Boolean(props.searchable && props.multi && displayValue.value))
const inputPlaceholder = computed(() => summaryPlaceholder.value ? displayValue.value : props.label ? props.placeholder : resolvedPlaceholder.value)
const isFocused = computed(() => focused.value || comboboxOpen.value)
const isFloated = computed(() => Boolean(isFocused.value || displayValue.value || query.value || (props.label && props.placeholder)))

const field = computed(() => resolveFieldState({
  supportingText: props.helperMessage, errorText: props.error,
  ariaInvalid: attrs['aria-invalid'] ?? attrs.ariaInvalid,
}))

function onOpenChange(open: boolean) {
  comboboxOpen.value = open
  if (!open) query.value = null
}

function onInputValueChange(value: string) {
  if (props.searchable && (query.value !== null || value !== displayValue.value)) query.value = value
}

function onContainerClick(event: MouseEvent) {
  if (props.searchable || props.disabled || !(event.target instanceof Element) || event.target.closest('button')) return
  event.preventDefault()
  input.value?.focus()
  onOpenChange(!comboboxOpen.value)
}

function onSpace(event: KeyboardEvent) {
  if (props.searchable || props.disabled) return
  event.preventDefault()
  if (!event.repeat) onOpenChange(!comboboxOpen.value)
}

function onEnter(event: KeyboardEvent) {
  if (props.searchable || props.disabled || comboboxOpen.value) return
  event.preventDefault()
  onOpenChange(true)
}

const showClear = computed(() => !props.disabled && props.clearable && hasOptionSelection(modelValue.value))
const filteredData = computed(() => {
  const search = query.value?.toLowerCase()
  return search ? keyedOptions.value.filter(({ item }) => itemLabel(item).toLowerCase().includes(search)) : keyedOptions.value
})

const { setModelValue, watchSelection } = useOptionSelection(modelValue, () => source.context(props.multi, props.asWhole), (value, { pick }) => {
  const items = Array.isArray(value) ? value : hasOptionSelection(value) ? [value] : []
  return [Array.isArray(value), ...items.flatMap((item) => [isRecord(item), identity(item, pick)])]
})

function commitSelection(selection: Option | Option[] | null) {
  if (props.disabled) return
  query.value = null; suppressDefault = !hasOptionSelection(selection)
  setModelValue(!selection || Array.isArray(selection) ? selection : singleValue(selection))
  props.onSelect?.(selection); emit('validation:touch')
}
const handleControlValueChange = (value: string | string[] | null | undefined) => commitSelection(Array.isArray(value)
  ? value.map((key) => byKey.value.get(key)).filter((item): item is Option => item !== undefined)
  : byKey.value.get(value ?? '') ?? null)
const clearStale = (value: SelectModelValue) => { suppressDefault = true; setModelValue(value) }

watchSelection(({ change, model }) => {
  if (change === 'model') suppressDefault = false
  if (change === 'stale') clearStale(props.multi ? [] : null)
  if (change !== 'static' || !hasOptionSelection(model)) return
  const keys = new Set(staticKeys.value)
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
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)" class="w-full min-w-0 max-w-full" v-slot="{ controlBindings }">
    <SearchCombobox :model-value="controlValue ?? null" :open="comboboxOpen" :multiple="props.multi" :disabled="props.disabled"
      :ignore-filter="true" :open-on-click="props.searchable" :reset-search-term-on-blur="false" :reset-search-term-on-select="false"
      @update:model-value="handleControlValueChange" @update:open="onOpenChange">
      <div data-slot="text-field" :data-variant="props.variant" :data-disabled="props.disabled || undefined"
        :data-invalid="field.invalid || undefined" :data-focused="isFocused || undefined" :data-floated="isFloated || field.invalid || undefined">
        <div ref="anchorContainer" data-slot="text-field-container" :data-readonly-select="!props.searchable || undefined" @click.capture="onContainerClick">
          <fieldset v-if="props.variant === 'outlined'" data-slot="text-field-outline" aria-hidden="true" />
          <label v-if="labelText" :id="labelId" :for="controlBindings.id || id" data-slot="text-field-label">{{ labelText }}</label>
          <div data-slot="text-field-content">
            <ComboboxInput as-child
              v-bind="{ ...nativeAttrs($attrs, controlBindings), required: undefined, 'aria-invalid': field.ariaInvalid,
                'aria-describedby': [controlBindings['aria-describedby'], field.supporting && supportingId].filter(Boolean).join(' ') || undefined }"
              :model-value="inputValue" :display-value="() => displayValue" @update:model-value="onInputValueChange">
              <input ref="input" :id="controlBindings.id || id" data-slot="text-field-input" class="truncate"
                :class="{ 'select-summary': summaryPlaceholder }" :placeholder="inputPlaceholder"
                :aria-autocomplete="props.searchable ? 'list' : 'none'" :readonly="!props.searchable" :inputmode="props.searchable ? undefined : 'none'"
                @focus="focused = true" @blur="focused = false"
                @keydown.enter.capture="onEnter" @keydown.space="onSpace" />
            </ComboboxInput>
          </div>
          <span data-slot="text-field-trailing" class="flex items-center gap-0.5">
            <IconButton v-if="showClear" variant="standard" size="sm" type="button" :ariaLabel="uiDefaults.clearSelectionLabel"
              class="select-clear" @click.stop="commitSelection(props.multi ? [] : null)"><Icon name="close" size="sm" /></IconButton>
            <ComboboxTrigger v-bind="{ type: 'button', tabindex: -1 }" />
          </span>
        </div>
        <div v-if="field.supporting" data-slot="text-field-supporting-row">
          <span :id="supportingId" :role="props.error ? 'alert' : undefined" data-slot="text-field-supporting">{{ field.supporting }}</span>
        </div>
      </div>
      <ComboboxContent :anchor="anchorContainer" match-width align="start" class="max-h-80">
        <LoadingState v-if="loading" size="sm" />
        <div v-else-if="sourceError" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-error">
          <span>{{ sourceError.message }}</span>
          <Button type="button" variant="text" @click="source.refresh">{{ uiDefaults.retryLabel }}</Button>
        </div>
        <template v-else-if="filteredData.length">
          <ComboboxItem v-for="{ key, item } in filteredData" :key="key" :value="key"
            @select="controlValue === key && commitSelection(item)">{{ itemLabel(item) }}</ComboboxItem>
        </template>
        <ComboboxEmpty v-else class="px-4 py-3 text-xs text-muted">{{ uiDefaults.emptyOptionsLabel }}</ComboboxEmpty>
      </ComboboxContent>
    </SearchCombobox>
  </BaseInput>
</template>

<style scoped>
.select-clear {
  color: inherit;
}

.select-summary::placeholder {
  color: var(--m3-field-color);
}

[data-readonly-select] [data-slot="text-field-input"] {
  position: absolute;
  inset: 0;
  width: 100%;
  padding-inline: 16px 64px;
}

[data-readonly-select]:has(label) [data-slot="text-field-input"] {
  padding-block-start: 16px;
}

[data-readonly-select]:has(.select-clear) [data-slot="text-field-input"] {
  padding-inline-end: 104px;
}

[data-readonly-select] [data-slot="text-field-label"] {
  pointer-events: none;
}

[data-readonly-select] [data-slot="text-field-trailing"] {
  pointer-events: none;
}

[data-readonly-select] [data-slot="text-field-trailing"] :deep(button) {
  pointer-events: auto;
}

[data-slot="text-field"]:not([data-disabled]) [data-readonly-select],
[data-slot="text-field"]:not([data-disabled]) [data-readonly-select] :is(label, input) {
  cursor: pointer;
}

[data-slot="text-field"][data-disabled] [data-readonly-select],
[data-slot="text-field"][data-disabled] [data-readonly-select] :is(label, input) {
  cursor: default;
}
</style>
