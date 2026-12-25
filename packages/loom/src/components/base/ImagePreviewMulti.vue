<script setup lang="ts">
import type { AssetValue } from '../../assets/index'
import ImagePreview from './ImagePreview.vue'

const props = defineProps<{
  images?: { url: string; thumbnail?: string; alt?: string }[]
  assets?: AssetValue[]
  isOpen?: boolean
  disableControls?: boolean
}>()
defineSlots<{
  trigger?: () => unknown
  'overlay-actions'?: () => unknown
  thumbnail?: () => unknown
  empty?: () => unknown
  preview?: () => unknown
  caption?: () => unknown
}>()
</script>

<template>
  <ImagePreview v-bind="props" empty-icon="eye-off">
    <template v-for="(_, name) in $slots" :key="name" #[name]><slot :name="name" /></template>
  </ImagePreview>
</template>
