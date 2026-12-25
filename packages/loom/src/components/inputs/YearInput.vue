<script setup lang="ts">
import DatepickerControlInput from './DatepickerControlInput.vue'
import { periodProps } from './dateInput.utils'

const props = defineProps(periodProps)
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<Date | number>()
if (!modelValue.value && props.defaultToCurrent) modelValue.value = new Date().getFullYear()
</script>

<template>
  <DatepickerControlInput v-bind="props" v-model="modelValue" period="year" @validation:touch="emit('validation:touch')" />
</template>
