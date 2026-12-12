<script setup lang="ts">
import type { ContentLocale } from '@carta/contracts'
import { SelectInput } from '@southneuhof/loom'

defineProps<{ modelValue: string; locales: readonly ContentLocale[] }>()
const emit = defineEmits<{ 'update:modelValue': [name: string] }>()

function change(value: unknown) {
  if (typeof value === 'string') emit('update:modelValue', value)
}
</script>

<template>
  <SelectInput
    :model-value="modelValue"
    :data="locales"
    label="Content language"
    pick="name"
    view="label"
    :searchable="false"
    :clearable="false"
    @update:model-value="change"
  />
</template>
