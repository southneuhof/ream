<script setup lang="ts">
import { cn, type ClassValue } from '@southneuhof/loom-m3-core/tailwind'
import { CircularProgress, LoadingIndicator } from '@southneuhof/loom-m3-vue'

const props = withDefaults(defineProps<{
  variant?: 'indicator' | 'circular'
  size?: 'sm' | 'md' | 'lg'
  contained?: boolean
  modelValue?: number | null
  max?: number
  label?: string
  class?: ClassValue
}>(), {
  variant: 'indicator',
  size: 'md',
  label: 'Loading',
})

const circularSizes = { sm: 24, md: 36, lg: 48 }
</script>

<template>
  <LoadingIndicator
    v-if="variant === 'indicator'"
    :size="size"
    :contained="contained"
    :label="label"
    :class="cn(size === 'sm' && 'size-6', props.class)"
  />
  <CircularProgress
    v-else
    :size="circularSizes[size]"
    :model-value="modelValue"
    :max="max"
    :ariaLabel="label"
    :class="props.class"
  />
</template>
