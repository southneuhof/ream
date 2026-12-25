<script setup lang="ts">
import { computed } from 'vue'
import DatepickerControlInput from './DatepickerControlInput.vue'
import { parseLocalDate, periodProps, serializeLocalDate } from './dateInput.utils'

const props = defineProps({ ...periodProps, minDate: String })
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<string | null>()
if (props.defaultToCurrent) {
  const today = new Date()
  today.setDate(1)
  modelValue.value = serializeLocalDate(today)
}
const internalValue = computed<{ month: number | string; year: number | string } | null>({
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
</script>

<template>
  <DatepickerControlInput v-bind="props" v-model="internalValue" period="month" @validation:touch="emit('validation:touch')" />
</template>
