<script setup lang="ts">
import { useAttrs, type PropType } from 'vue'
import { RadioGroup, RadioGroupItem } from '@southneuhof/loom-m3-vue'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  checked: {
    type: Boolean,
    required: false,
    default: false,
  },
  description: {
    type: String,
    required: false,
  },
  direction: {
    type: String as PropType<'column' | 'row'>,
    default: 'row',
  },
})

const attrs = useAttrs()
const emit = defineEmits<{ 'update:checked': [value: boolean] }>()

function controlAttrs(): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(attrs).filter(([key]) => key === 'id' || key === 'name' || key === 'disabled' || key === 'required' || key === 'tabindex' || key.startsWith('aria-')),
  )
}

function wrapperAttrs(): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(attrs).filter(([key]) => key !== 'id' && key !== 'name' && key !== 'disabled' && key !== 'required' && key !== 'tabindex' && !key.startsWith('aria-')),
  )
}
</script>

<template>
  <RadioGroup
    v-bind="wrapperAttrs()"
    :model-value="checked ? 'option' : ''"
    :class="direction === 'row' ? 'flex-row' : 'flex-col [&_[data-slot=radio-group-field]]:flex-col'"
  >
    <RadioGroupItem
      v-bind="controlAttrs()"
      value="option"
      :label="description"
      @click="emit('update:checked', !checked)"
    >
      <template v-if="$slots.label" #default><slot name="label" /></template>
    </RadioGroupItem>
  </RadioGroup>
</template>
