<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { twMerge } from 'tailwind-merge'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import type { PreviewImage } from './imagePreviewSource'
import Icon from './Icon.vue'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  image?: PreviewImage
  invalid?: boolean
  disableControls?: boolean
  detailFromThumbnail?: boolean
  square?: boolean
  emptyIcon?: 'eye-off' | 'user'
}>(), { square: true })
const open = defineModel<boolean>('open', { required: true })
const thumbAttempt = ref(0)
const detailAttempt = ref(0)

function candidates(first: string | undefined, second: string | undefined): string[] {
  return [...new Set([first, second].filter((url): url is string => Boolean(url)))]
}

const thumbnails = computed(() => candidates(props.image?.thumbnail, props.image?.url))
const details = computed(() => props.detailFromThumbnail
  ? thumbnails.value
  : candidates(props.image?.url, props.image?.thumbnail))
const thumbnailSrc = computed(() => thumbnails.value[thumbAttempt.value])
const detailSrc = computed(() => details.value[detailAttempt.value])

watch(() => [props.image?.url, props.image?.thumbnail], () => {
  thumbAttempt.value = 0
  detailAttempt.value = 0
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <button type="button" class="cursor-pointer"><slot name="trigger" /></button>
    </DialogTrigger>
    <div v-else :class="twMerge('relative flex w-28 items-center justify-center rounded-xl bg-surface-container-high', square && 'aspect-square', $attrs.class as string)">
      <template v-if="thumbnailSrc || detailSrc || $slots['image-thumbnail']">
        <DialogTrigger v-if="disableControls" as-child>
          <button type="button" aria-label="Preview image" class="absolute inset-0 cursor-pointer rounded-xl hover:bg-scrim/12 focus-visible:outline-2 focus-visible:outline-primary" />
        </DialogTrigger>
        <div v-else class="absolute inset-0 flex items-center justify-center gap-2 rounded-xl bg-scrim/12 opacity-0 transition-opacity duration-100 hover:opacity-100 focus-within:opacity-100">
          <DialogTrigger as-child>
            <IconButton variant="filled" class="bg-info text-on-info" type="button" ariaLabel="Preview image">
              <Icon size="lg" name="eye" />
            </IconButton>
          </DialogTrigger>
          <slot name="actions" />
        </div>
      </template>
      <slot v-if="$slots['image-thumbnail']" name="image-thumbnail" />
      <img v-else-if="thumbnailSrc" class="h-full w-full rounded-xl object-cover" :src="thumbnailSrc" :alt="image?.alt ?? ''" @error="thumbAttempt++" />
      <slot v-else-if="!invalid" name="no-image"><Icon :name="emptyIcon ?? 'user'" size="lg" /></slot>
    </div>
    <p v-if="invalid && !open" role="alert" class="text-sm text-error">Invalid asset value.</p>
    <DialogContent class="flex w-full min-w-0 max-h-[95vh] max-w-screen-lg items-center justify-center bg-transparent p-4 shadow-none">
      <DialogTitle class="sr-only">Image preview</DialogTitle>
      <DialogDescription class="sr-only">Preview selected image.</DialogDescription>
      <div class="relative">
        <button type="button" data-testid="image-preview-close" aria-label="Close image preview" class="absolute right-4 top-4 z-10 text-on-surface" @click="open = false">
          <Icon name="close" />
        </button>
        <slot v-if="$slots['image-detail']" name="image-detail" />
        <img v-else-if="detailSrc" class="max-h-[85vh] rounded-xl object-scale-down" :src="detailSrc" :alt="image?.alt ?? ''" @error="detailAttempt++" />
        <div v-else class="flex size-60 items-center justify-center rounded-xl bg-surface-container-high text-muted">
          <p v-if="image?.invalid" :role="open ? 'alert' : undefined" class="text-error">Invalid asset value.</p>
          <Icon v-else :name="emptyIcon ?? 'user'" size="lg" />
        </div>
        <div v-if="$slots['image-description']" class="absolute bottom-4 left-4 max-w-[calc(100%-2rem)] rounded-xl bg-scrim/18 px-4 py-2 text-sm text-white break-words">
          <slot name="image-description" />
        </div>
        <slot name="navigation" />
      </div>
    </DialogContent>
  </Dialog>
</template>
