<script setup lang="ts">
import { Chip } from '@southneuhof/loom-m3-vue'
import { computed } from 'vue'

type StatusChipColor = 'primary' | 'secondary' | 'tertiary' | 'warning' | 'error' | 'info' | 'success' | 'neutral'

const props = withDefaults(defineProps<{
  color?: StatusChipColor | null
  variant?: 'fill' | 'tonal' | 'outline'
  interactive?: boolean
}>(), {
  color: 'primary',
  variant: 'fill',
  interactive: false,
})

const colorMap = {
  primary: ['bg-primary text-on-primary', 'bg-primary-container text-on-primary-container', 'outline-primary/[24%]'],
  secondary: ['bg-secondary text-on-secondary', 'bg-secondary-container text-on-secondary-container', 'outline-secondary/[24%]'],
  tertiary: ['bg-tertiary text-on-tertiary', 'bg-tertiary-container text-on-tertiary-container', 'outline-tertiary/[24%]'],
  success: ['bg-success text-on-success', 'bg-success-container text-on-success-container', 'outline-success/[24%]'],
  error: ['bg-error text-on-error', 'bg-error-container text-on-error-container', 'outline-error/[24%]'],
  warning: ['bg-warning text-on-warning', 'bg-warning-container text-on-warning-container', 'outline-warning/[24%]'],
  info: ['bg-info text-on-info', 'bg-info-container text-on-info-container', 'outline-info/[24%]'],
  neutral: ['bg-surface-variant text-on-surface-variant', 'bg-surface-container-high text-on-surface', 'outline-outline/[24%]'],
}
const variants = { fill: 0, tonal: 1, outline: 2 }
const tone = computed(() => props.color === null
  ? 'bg-surface-container-highest text-on-surface'
  : [colorMap[props.color][variants[props.variant]], props.variant === 'outline' && 'bg-transparent outline outline-1 -outline-offset-1'])
</script>

<template>
  <Chip v-if="interactive" variant="assist" :class="['w-fit whitespace-nowrap border-0', tone]">
    <slot />
  </Chip>
  <span v-else :class="['inline-flex w-fit items-center whitespace-nowrap rounded-m3-sm px-2 py-1 m3-label-large', tone]">
    <slot />
  </span>
</template>
