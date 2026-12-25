<script setup lang="ts">
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { DateRangePicker } from '@southneuhof/loom-m3-vue'
import { computed, type PropType } from 'vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import BaseInput from './BaseInput.vue'
import { commonProps, type ValidationEvents } from './commonprops'
import { datepickerTeleportProp, parseLocalDate, serializeLocalDate } from './dateInput.utils'
import { fieldAttrs, fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  placeholder: String, locale: String, unit: { type: String as PropType<'arbitrary' | 'week'>, default: 'arbitrary' },
  inline: Boolean, teleport: datepickerTeleportProp, ...commonProps,
})
const emit = defineEmits<ValidationEvents>()
const modelValue = defineModel<string[]>()
const uiDefaults = useFrameworkUiDefaults()
const locale = computed(() => props.locale ?? uiDefaults.locale)
const dates = computed(() => {
  const start = parseLocalDate(modelValue.value?.at(0))
  const end = parseLocalDate(modelValue.value?.at(1))
  return start && end ? { start, end } : undefined
})
const range = computed<[string, string] | undefined>(() => {
  const start = serializeLocalDate(dates.value?.start)
  const end = serializeLocalDate(dates.value?.end)
  return start && end ? [start, end] : undefined
})
const displayValue = computed(() => {
  if (!dates.value) return
  const format = new Intl.DateTimeFormat(locale.value, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  return `${format.format(dates.value.start)} - ${format.format(dates.value.end)}`
})
</script>

<template>
  <BaseInput v-bind="inline ? fieldAttrs(props, $attrs) : fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <div @focusout.stop>
      <DateRangePicker v-bind="{ ...(inline && label ? { 'aria-label': label } : {}), ...nativeAttrs($attrs, controlBindings) }"
        :variant="props.variant"
        :label="inline ? undefined : fieldLabel(label, required)"
        :supporting-text="inline ? undefined : helperMessage" :error-text="inline ? undefined : error" :error="inline && Boolean(error)"
        :model-value="range" :mode="inline ? 'inline' : 'docked'" :unit="unit" :locale="locale"
        :placeholder="placeholder" :display-value="displayValue" :teleport="teleport"
        @update:model-value="modelValue = $event ?? []" @invalid="emit('validation:error', $event ? 'Enter a valid date range.' : undefined)" @blur="emit('validation:touch')" />
    </div>
  </BaseInput>
</template>
