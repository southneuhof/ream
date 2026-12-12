<script setup lang="ts">
import Datepicker from '@vuepic/vue-datepicker'
import BaseInput from './BaseInput.vue'
import { parseLocalDate, serializeLocalDate } from './dateInput.utils'
import DatepickerControlInput from './DatepickerControlInput.vue'
import DatepickerInputIcon from './DatepickerInputIcon.vue'
import { useFrameworkUi } from '../../adapters/projectAdapters'
import { commonProps } from './commonprops'
import { computed } from 'vue'
import { datepickerInputBindings, datepickerPopupClass, datepickerPopupConfig, datepickerTeleportProp, useDatepickerBlur } from './datepickerPopup'

const props = defineProps({
  locale: { type: String, default: 'id-ID' },
  inline: Boolean,
  defaultToCurrent: Boolean,
  placeholder: String,
  minDate: String,
  teleport: datepickerTeleportProp,
  ...commonProps,
})

const ui = useFrameworkUi()
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<string | null>()

type Month = { month: number | string; year: number | string }

const { markModelUpdated, handleBlur } = useDatepickerBlur(() => emit('validation:touch'))

if (props.defaultToCurrent) {
  const today = new Date()
  today.setDate(1)
  modelValue.value = serializeLocalDate(today)
}

const internalValue = computed<Month | null>({
  get() {
    const date = parseLocalDate(modelValue.value)
    return date ? { month: date.getMonth(), year: date.getFullYear() } : null
  },
  set(month) {
    const date = month ? new Date(2000, 0, 1) : undefined
    if (date && month) date.setFullYear(Number(month.year), Number(month.month), 1)
    modelValue.value = serializeLocalDate(date) ?? null
  },
})
const displayFormatter = (date: Date) => date.toLocaleDateString(props.locale, { year: 'numeric', month: 'long' })
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <Datepicker
      v-model="internalValue"
      :disabled="controlBindings.disabled"
      :required="controlBindings.required"
      :min-date="props.minDate"
      :placeholder="props.placeholder"
      month-picker
      :inline="inline"
      :format="displayFormatter"
      :dark="ui.colorPreference().value === 'dark'"
      :teleport="teleport"
      :config="datepickerPopupConfig"
      :class="datepickerPopupClass"
      @focusout.stop
      @update:model-value="markModelUpdated"
      @blur="handleBlur"
    >
      <template #dp-input="picker">
        <DatepickerControlInput
          :control-bindings="controlBindings"
          v-bind="datepickerInputBindings(picker)"
          input-mode="none"
          :placeholder="props.placeholder"
        />
      </template>
      <template #input-icon><DatepickerInputIcon /></template>
    </Datepicker>
  </BaseInput>
</template>
