<script setup lang="ts">
import { computed, watch, type PropType } from 'vue'
import type { OptionReadSource } from './useOptionSource'
import type { OptionLoad } from '../../contracts/load'
import type { QueryNamespace } from '../../query/contracts'
import { RadioGroup, RadioGroupItem } from '@southneuhof/loom-m3-vue'
import LoadingState from '../base/LoadingState.vue'
import { commonProps } from './commonprops'
import BaseInput from './BaseInput.vue'
import { useFieldAttrs } from './useFieldAttrs'
import { sameOptionSourceContext, useOptionSelection, useOptionSource } from './useOptionSource'

defineOptions({ inheritAttrs: false })
type Option = Record<string, unknown>

const props = defineProps({
  data: Array as PropType<readonly Option[]>,
  load: Function as PropType<OptionLoad<Option>>,
  source: Object as PropType<OptionReadSource<Option>>,
  resource: String as PropType<string>,
  namespace: String as PropType<QueryNamespace>,
  view: { type: String, default: 'name' },
  pick: { type: String, default: 'id' },
  variant: { type: String as PropType<'native' | 'card'>, default: 'native' },
  direction: { type: String as PropType<'row' | 'column'>, default: 'row' },
  defaultValue: { type: [String, Number, Boolean] as PropType<string | number | boolean>, default: undefined },
  searchParameters: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  ...commonProps,
})
const modelValue = defineModel<string | number | boolean>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const source = useOptionSource(props, (options) => options.map((item) => item[props.pick]))
const { options: data, loading, error, refresh } = source
const directionClass = {
  row: 'flex flex-row gap-x-8 gap-y-4',
  column: 'flex flex-col gap-1',
}
const selectedOption = computed(() => {
  const index = data.value.findIndex((item) => Object.is(item[props.pick], modelValue.value))
  return index < 0 ? '' : String(index)
})
let suppressDefault = false

function readContext() {
  return { source: source.externalContext.value, pick: props.pick }
}

const { setModelValue, watchSelection } = useOptionSelection({
  model: modelValue,
  readContext,
  sameContext: (left, right) => left.pick === right.pick && sameOptionSourceContext(left.source, right.source),
  isStatic: (context) => context.source.mode === 'data',
  identify: (value) => value,
  sameIdentity: Object.is,
})

function choose(value: unknown): void {
  if (props.disabled || (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')) return
  suppressDefault = false
  setModelValue(value)
  emit('validation:touch')
}

function chooseOption(index: string | undefined) {
  if (!index) return
  const option = data.value[Number(index)]
  if (option) choose(option[props.pick])
}

function applyDefault(): void {
  if (!loading.value && !suppressDefault && props.defaultValue !== undefined && modelValue.value == null) {
    setModelValue(props.defaultValue)
  }
}

watchSelection(({ change }) => {
  const missing = change === 'static' && modelValue.value != null
    && !props.data?.some((item) => Object.is(item[props.pick], modelValue.value))
  if (missing || change === 'stale') {
    suppressDefault = true
    setModelValue(undefined)
  } else if (change === 'model') {
    suppressDefault = false
  }
})

watch(loading, applyDefault, { immediate: true })
</script>

<template>
  <BaseInput v-bind="fieldProps()" group-label v-slot="{ controlBindings }">
    <LoadingState v-if="loading" size="sm" label="Loading options…" />
    <p v-else-if="error" class="text-error">{{ error.message }} <button type="button" @click="refresh">Try again</button></p>
    <RadioGroup
      v-else-if="data.length"
      :model-value="selectedOption"
      :orientation="direction === 'row' ? 'horizontal' : 'vertical'"
      :disabled="props.disabled"
      :required="props.required"
      :name="typeof $attrs.name === 'string' ? $attrs.name : controlBindings.id"
      v-bind="{
        ...nativeAttrs(),
        'aria-labelledby': $attrs['aria-labelledby'] ?? (label ? `${controlBindings.id}-label` : undefined),
        'aria-describedby': controlBindings['aria-describedby'],
        'aria-invalid': controlBindings['aria-invalid'],
        'aria-required': controlBindings['aria-required'],
      }"
      :class="[directionClass[direction], $attrs.class]"
      @update:model-value="chooseOption"
    >
      <RadioGroupItem
        v-for="(item, index) in data"
        :key="index"
        :id="index === 0 ? controlBindings.id : undefined"
        :value="String(index)"
        :label="String(item[view] ?? '')"
        v-bind="{ 'aria-describedby': controlBindings['aria-describedby'], 'aria-invalid': controlBindings['aria-invalid'] }"
        :class="variant === 'card' ? 'rounded-m3-sm bg-surface-container-high' : undefined"
        @click="selectedOption === String(index) && choose(item[pick])"
      >
        <template v-if="$slots.label" #default>
          <slot name="label" :data="item" />
        </template>
      </RadioGroupItem>
    </RadioGroup>
    <p v-else class="text-muted">Tidak ada data</p>
  </BaseInput>
</template>
