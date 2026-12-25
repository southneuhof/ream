<script setup lang="ts">
import { SearchBar } from '@southneuhof/loom-m3-vue'
import { onBeforeUnmount, ref, watch } from 'vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  debounced?: boolean; placeholder?: string; clearable?: boolean; ariaLabel?: string; 'aria-label'?: string
}>(), { debounced: true, placeholder: 'Search...', clearable: true })

const modelValue = defineModel<string>({ default: '' })
const value = ref(modelValue.value)
let timer: ReturnType<typeof setTimeout> | undefined

function updateValue(next: string) {
  value.value = next
  clearTimeout(timer)
  if (next === modelValue.value) return
  if (props.debounced) timer = setTimeout(() => { modelValue.value = next }, 300)
  else modelValue.value = next
}
function clear() { clearTimeout(timer); modelValue.value = '' }

watch(modelValue, (next) => { clearTimeout(timer); value.value = next })
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <SearchBar :model-value="value" :placeholder="placeholder" :clearable="clearable" :ariaLabel="ariaLabel ?? props['aria-label']"
    class="min-w-0 w-full sm:w-72" @update:model-value="updateValue" @clear="clear" v-bind="$attrs">
    <template v-for="(_, name) in $slots" :key="name" #[name]><slot :name="name" /></template>
  </SearchBar>
</template>
