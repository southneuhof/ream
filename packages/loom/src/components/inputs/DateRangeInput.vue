<script setup lang="ts">
import { DateRangePicker } from '@southneuhof/loom-m3-vue'
import { computed, type PropType } from 'vue'
import BaseInput from './BaseInput.vue'
import { parseLocalDate, serializeLocalDate } from './dateInput.utils'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { commonProps } from './commonprops'
import { datepickerTeleportProp } from './datepickerPopup'

const props = defineProps({
  placeholder: String,
  locale: String,
  unit: { type: String as PropType<'arbitrary' | 'week'>, default: 'arbitrary' },
  inline: Boolean,
  teleport: datepickerTeleportProp,
  ...commonProps,
})

const emit = defineEmits<{
  'validation:touch': []
  'validation:error': [message: string | undefined]
}>()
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
  if (!dates.value) return undefined
  const formatter = new Intl.DateTimeFormat(locale.value, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })
  return `${formatter.format(dates.value.start)} - ${formatter.format(dates.value.end)}`
})

</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div @focusout.stop>
      <DateRangePicker
        v-bind="{ ...controlBindings, ...(label ? { 'aria-label': label } : {}) }"
        :model-value="range"
        :mode="inline ? 'inline' : 'docked'"
        :unit="unit"
        :locale="locale"
        :placeholder="placeholder"
        :display-value="displayValue"
        :error="Boolean(error)"
        :teleport="teleport"
        @update:model-value="modelValue = $event ?? []"
        @invalid="emit('validation:error', $event ? 'Enter a valid date range.' : undefined)"
        @blur="emit('validation:touch')"
      />
    </div>
  </BaseInput>
</template>
