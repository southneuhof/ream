<script setup lang="ts">
import { computed } from 'vue'
import type { AssetValue } from '../../assets/contracts'
import ImagePreviewDialog from './ImagePreviewDialog.vue'
import { useImagePreviewOpen, useImagePreviewSource } from './imagePreviewSource'

const props = withDefaults(defineProps<{
  imageURL?: string
  thumbnailURL?: string
  asset?: AssetValue | null
  isOpen?: boolean
  square?: boolean
  disableControls?: boolean
}>(), { square: true })

const resolveImages = useImagePreviewSource()
const image = computed(() => resolveImages(
  props.asset === undefined ? undefined : [props.asset],
  props.imageURL === undefined && props.thumbnailURL === undefined
    ? undefined
    : [{ url: props.imageURL, thumbnail: props.thumbnailURL }],
)[0])
const open = useImagePreviewOpen(() => props.isOpen)
</script>

<template>
  <ImagePreviewDialog v-model:open="open" :image="image" :invalid="image?.invalid" :disable-controls="disableControls" :square="square" detail-from-thumbnail>
    <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <template v-if="$slots['image-thumbnail']" #image-thumbnail><slot name="image-thumbnail" /></template>
    <template v-if="$slots['image-detail']" #image-detail><slot name="image-detail" /></template>
    <template v-if="$slots['image-description']" #image-description><slot name="image-description" /></template>
    <template v-if="$slots['no-image']" #no-image><slot name="no-image" /></template>
  </ImagePreviewDialog>
</template>
