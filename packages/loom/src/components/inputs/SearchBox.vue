<script setup lang="ts">
import { SearchBar } from '@southneuhof/loom-m3-vue'
import { onBeforeUnmount, ref, watch } from 'vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  debounced?: boolean
  placeholder?: string
  clearable?: boolean
  ariaLabel?: string
  'aria-label'?: string
}>(), {
  debounced: true,
  placeholder: 'Search...',
  clearable: true,
})

const modelValue = defineModel<string>({ default: '' })
const value = ref(modelValue.value)
let debounceTimer: ReturnType<typeof setTimeout> | undefined

function updateValue(next: string) {
  value.value = next
  clearTimeout(debounceTimer)
  if (next === modelValue.value) return
  if (props.debounced) {
    debounceTimer = setTimeout(() => { modelValue.value = next }, 300)
  } else {
    modelValue.value = next
  }
}

function clear() {
  clearTimeout(debounceTimer)
  modelValue.value = ''
}

watch(modelValue, (next) => {
  clearTimeout(debounceTimer)
  value.value = next
})
onBeforeUnmount(() => clearTimeout(debounceTimer))
</script>

<template>
  <SearchBar
    :model-value="value"
    :placeholder="placeholder"
    :clearable="clearable"
    :ariaLabel="ariaLabel"
    @update:model-value="updateValue"
    @clear="clear"
    v-bind="$attrs"
  >
    <template v-if="$slots.leading" #leading><slot name="leading" /></template>
    <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    <template v-if="$slots['clear-icon']" #clear-icon><slot name="clear-icon" /></template>
  </SearchBar>
</template>
