<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { IconButton } from '@southneuhof/loom-m3-vue'
import type { AssetValue } from '../../assets/contracts'
import { useImagePreviewOpen, useImagePreviewSource, type ImageSource } from './imagePreviewSource'
import ImagePreviewDialog from './ImagePreviewDialog.vue'
import Icon from './Icon.vue'

const props = defineProps<{
  images?: ImageSource[]
  assets?: AssetValue[]
  isOpen?: boolean
  disableControls?: boolean
}>()

const open = useImagePreviewOpen(() => props.isOpen)
const resolveImages = useImagePreviewSource()
const images = computed(() => resolveImages(props.assets, props.images))
const currentIndex = ref(0)
const currentImage = computed(() => images.value[currentIndex.value])
const count = computed(() => images.value.length)

watch(count, (length) => { currentIndex.value = Math.min(currentIndex.value, Math.max(0, length - 1)) })
</script>

<template>
  <ImagePreviewDialog
    v-model:open="open"
    :image="currentImage"
    :invalid="images.some((image) => image.invalid)"
    :disable-controls="disableControls"
    empty-icon="eye-off"
  >
    <template v-if="$slots.trigger" #trigger><slot name="trigger" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <template v-if="$slots['no-image']" #no-image><slot name="no-image" /></template>
    <template v-if="count > 1" #navigation>
      <div class="absolute bottom-4 left-4 right-4 flex items-center justify-between">
        <IconButton variant="filled" type="button" :disabled="currentIndex === 0" ariaLabel="Previous image" @click="currentIndex--">
          <Icon name="arrow-left-s" />
        </IconButton>
        <span class="text-white">{{ currentIndex + 1 }} / {{ count }}</span>
        <IconButton variant="filled" type="button" :disabled="currentIndex >= count - 1" ariaLabel="Next image" @click="currentIndex++">
          <Icon name="arrow-right-s" />
        </IconButton>
      </div>
    </template>
  </ImagePreviewDialog>
</template>
