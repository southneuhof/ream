<script setup lang="ts">
import { cn, type ClassValue } from '@southneuhof/loom-m3-core/tailwind'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import Loader from './Loader.vue'

const props = withDefaults(defineProps<{
  size?: 'sm' | 'md' | 'lg'
  label?: string
  class?: ClassValue
}>(), { size: 'md' })

const uiDefaults = useFrameworkUiDefaults()
</script>

<template>
  <div :class="cn('grid w-full flex-1 place-items-center', size === 'sm' ? 'min-h-16' : 'min-h-40', props.class)">
    <Loader :size="size" :label="label ?? uiDefaults.loadingLabel" />
  </div>
</template>
