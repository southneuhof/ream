<script lang="ts">
export type StatusChipColor = 'primary' | 'secondary' | 'tertiary' | 'warning' | 'error' | 'info' | 'success' | 'neutral'
export type StatusChipVariant = 'fill' | 'tonal' | 'outline'
export interface StatusChipOption {
  readonly label?: string
  readonly color?: StatusChipColor | null
  readonly variant?: StatusChipVariant
}
</script>

<script setup lang="ts">
import { Chip } from '@southneuhof/loom-m3-vue'
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  color?: StatusChipColor | null
  variant?: StatusChipVariant
  interactive?: boolean
  label?: string
  value?: string | number | boolean | null
  options?: Readonly<Record<string, StatusChipOption>>
}>(), { color: undefined, variant: 'fill', interactive: false })

const colorMap: Record<StatusChipColor, readonly [string, string, string]> = {
  primary: ['bg-primary text-on-primary', 'bg-primary-container text-on-primary-container', 'outline-primary/[24%]'],
  secondary: ['bg-secondary text-on-secondary', 'bg-secondary-container text-on-secondary-container', 'outline-secondary/[24%]'],
  tertiary: ['bg-tertiary text-on-tertiary', 'bg-tertiary-container text-on-tertiary-container', 'outline-tertiary/[24%]'],
  success: ['bg-success text-on-success', 'bg-success-container text-on-success-container', 'outline-success/[24%]'],
  error: ['bg-error text-on-error', 'bg-error-container text-on-error-container', 'outline-error/[24%]'],
  warning: ['bg-warning text-on-warning', 'bg-warning-container text-on-warning-container', 'outline-warning/[24%]'],
  info: ['bg-info text-on-info', 'bg-info-container text-on-info-container', 'outline-info/[24%]'],
  neutral: ['bg-surface-variant text-on-surface-variant', 'bg-surface-container-high text-on-surface', 'outline-outline/[24%]'],
}
const matched = computed(() => (props.options && props.value !== undefined ? props.options[String(props.value)] : undefined))
const resolvedColor = computed<StatusChipColor | null>(() => {
  if (matched.value && matched.value.color !== undefined) return matched.value.color
  if (props.color !== undefined) return props.color
  return props.options ? null : 'primary'
})
const resolvedVariant = computed<StatusChipVariant>(() => matched.value?.variant ?? props.variant)
const resolvedLabel = computed(() => matched.value?.label ?? props.label ?? (props.value != null ? String(props.value) : props.options ? '-' : undefined))
const tone = computed(() => resolvedColor.value === null
  ? 'bg-surface-container-highest text-on-surface'
  : [colorMap[resolvedColor.value][resolvedVariant.value === 'fill' ? 0 : resolvedVariant.value === 'tonal' ? 1 : 2], resolvedVariant.value === 'outline' && 'bg-transparent outline outline-1 -outline-offset-1'])
</script>

<template>
  <Chip v-if="interactive" variant="assist" :class="['w-fit whitespace-nowrap border-0', tone]"><slot>{{ resolvedLabel }}</slot></Chip>
  <span v-else :class="['inline-flex w-fit items-center whitespace-nowrap rounded-m3-sm px-2 py-1 m3-label-large', tone]"><slot>{{ resolvedLabel }}</slot></span>
</template>
