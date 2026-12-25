<script setup lang="ts">
import { computed, watch, type PropType } from 'vue'
import { Button, Chip, ChipGroup, RadioGroup, RadioGroupItem } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import LoadingState from '../base/LoadingState.vue'
import BaseInput from './BaseInput.vue'
import { commonProps, type TouchValidationEvents } from './commonprops'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'
import { optionProps, useOptionSelection, useOptionSource } from './useOptionSource'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<'native' | 'card' | 'chip'>, default: 'native' },
  direction: { type: String as PropType<'row' | 'column'>, default: 'row' },
  defaultValue: { type: [String, Number, Boolean] as PropType<string | number | boolean>, default: undefined },
  ...optionProps, ...commonProps,
})
const modelValue = defineModel<string | number | boolean>()
const emit = defineEmits<TouchValidationEvents>()
const uiDefaults = useFrameworkUiDefaults()
const source = useOptionSource(props)
const { options: data, staticKeys, loading, error, refresh } = source
const selectedOption = computed(() => {
  const index = data.value.findIndex((item) => Object.is(item[props.pick], modelValue.value))
  return index < 0 ? '' : String(index)
})
let suppressDefault = false
const { setModelValue, watchSelection } = useOptionSelection(modelValue, source.context, (value) => [value])

function choose(value: unknown) {
  if (props.disabled || (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')) return
  suppressDefault = false
  setModelValue(value)
  emit('validation:touch')
}

function clear() {
  if (props.disabled || props.required) return
  suppressDefault = true
  setModelValue(undefined)
  emit('validation:touch')
}

watchSelection(({ change, model }) => {
  if ((change === 'static' && model != null && !staticKeys.value?.some((key) => Object.is(key, model))) || change === 'stale') {
    suppressDefault = true
    setModelValue(undefined)
  } else if (change === 'model') suppressDefault = false
})
watch(loading, (pending) => {
  if (!pending && !suppressDefault && props.defaultValue !== undefined && modelValue.value == null) setModelValue(props.defaultValue)
}, { immediate: true })
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" group-label v-slot="{ controlBindings }">
    <LoadingState v-if="loading" size="sm" label="Loading options…" />
    <p v-else-if="error" class="flex items-center gap-2 text-sm text-error"><span>{{ error.message }}</span><Button type="button" variant="text" @click="refresh">Try again</Button></p>
    <ChipGroup v-else-if="data.length && variant === 'chip'" selection="single" :model-value="selectedOption || undefined" :disabled="props.disabled"
      v-bind="{ ...nativeAttrs($attrs), 'aria-labelledby': $attrs['aria-labelledby'] ?? (label ? `${controlBindings.id}-label` : undefined), 'aria-describedby': controlBindings['aria-describedby'], 'aria-invalid': controlBindings['aria-invalid'] }"
      :class="$attrs.class"
      @update:model-value="(index) => (typeof index === 'string' && index !== '' ? choose(data[Number(index)]?.[pick]) : clear())">
      <Chip v-for="(item, index) in data" :key="index" variant="filter" :value="String(index)">
        <slot name="label" :data="item">{{ String(item[view] ?? '') }}</slot>
      </Chip>
    </ChipGroup>
    <RadioGroup v-else-if="data.length" :model-value="selectedOption" :orientation="direction === 'row' ? 'horizontal' : 'vertical'"
      :disabled="props.disabled" :required="props.required" :name="typeof $attrs.name === 'string' ? $attrs.name : controlBindings.id"
      v-bind="{ ...nativeAttrs($attrs), 'aria-labelledby': $attrs['aria-labelledby'] ?? (label ? `${controlBindings.id}-label` : undefined), 'aria-describedby': controlBindings['aria-describedby'], 'aria-invalid': controlBindings['aria-invalid'], 'aria-required': controlBindings['aria-required'] }"
      :class="[direction === 'row' ? 'flex flex-row gap-x-8 gap-y-4' : 'flex flex-col gap-1', $attrs.class]"
      @update:model-value="(index) => index && choose(data[Number(index)]?.[pick])">
      <RadioGroupItem v-for="(item, index) in data" :key="index" :id="index === 0 ? controlBindings.id : undefined"
        :value="String(index)" :label="String(item[view] ?? '')"
        v-bind="{ 'aria-describedby': controlBindings['aria-describedby'], 'aria-invalid': controlBindings['aria-invalid'] }"
        :class="variant === 'card' ? 'rounded-m3-sm bg-surface-container-high' : undefined"
        @click="selectedOption === String(index) && choose(item[pick])">
        <template v-if="$slots.label" #default><slot name="label" :data="item" /></template>
      </RadioGroupItem>
    </RadioGroup>
    <p v-else class="text-muted">{{ uiDefaults.emptyOptionsLabel }}</p>
  </BaseInput>
</template>
