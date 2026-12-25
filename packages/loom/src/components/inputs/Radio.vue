<script setup lang="ts">
import { useAttrs } from 'vue'
import { RadioGroup, RadioGroupItem } from '@southneuhof/loom-m3-vue'

defineOptions({ inheritAttrs: false })
withDefaults(defineProps<{ checked?: boolean; description?: string; direction?: 'column' | 'row' }>(), { checked: false, direction: 'row' })
const attrs = useAttrs()
const emit = defineEmits<{ 'update:checked': [value: boolean] }>()
const controlKeys = new Set(['id', 'name', 'disabled', 'required', 'tabindex'])
const pickAttrs = (control: boolean) => Object.fromEntries(Object.entries(attrs).filter(([key]) => (controlKeys.has(key) || key.startsWith('aria-')) === control))
</script>

<template>
  <RadioGroup v-bind="pickAttrs(false)" :model-value="checked ? 'option' : ''"
    :class="direction === 'row' ? 'flex-row' : 'flex-col [&_[data-slot=radio-group-field]]:flex-col'">
    <RadioGroupItem v-bind="pickAttrs(true)" value="option" :label="description" @click="emit('update:checked', !checked)">
      <template v-if="$slots.label" #default><slot name="label" /></template>
    </RadioGroupItem>
  </RadioGroup>
</template>
