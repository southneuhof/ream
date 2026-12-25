<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { twMerge } from 'tailwind-merge'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import { useAssetAdapter, type AssetValue } from '../../assets/index'
import Icon from './Icon.vue'

type ImageSource = { url: string; thumbnail?: string; alt?: string }
type PreviewImage = Partial<ImageSource> & { invalid?: boolean }

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  imageURL?: string
  thumbnailURL?: string
  asset?: AssetValue | null
  images?: ImageSource[]
  assets?: AssetValue[]
  isOpen?: boolean
  square?: boolean
  disableControls?: boolean
  emptyIcon?: 'eye-off' | 'user'
}>(), { square: true })
defineSlots<{
  trigger?: () => unknown
  'overlay-actions'?: () => unknown
  thumbnail?: () => unknown
  empty?: () => unknown
  preview?: () => unknown
  caption?: () => unknown
}>()

const adapter = useAssetAdapter({ optional: true })
const multi = computed(() => props.images !== undefined || props.assets !== undefined)
const list = computed<readonly PreviewImage[]>(() => {
  const assetList = multi.value ? props.assets : props.asset === undefined ? undefined : [props.asset]
  const rawList = multi.value
    ? props.images
    : props.imageURL === undefined && props.thumbnailURL === undefined ? undefined : [{ url: props.imageURL, thumbnail: props.thumbnailURL }]
  if (assetList === undefined) return rawList ?? []
  if (rawList !== undefined) throw new Error('[loom] ASSET_PREVIEW_SOURCE_CONFLICT')
  if (!adapter) throw new Error('[loom] ASSET_ADAPTER_REQUIRED')
  return assetList.map((value) => {
    if (value === null) return {}
    const asset = adapter.read(value)
    if (!asset) return { invalid: true }
    const preview = adapter.preview(asset)
    return { url: preview.imageURL, thumbnail: preview.thumbnailURL, alt: asset.name }
  })
})

const open = ref(Boolean(props.isOpen))
const index = ref(0)
const thumbAttempt = ref(0)
const detailAttempt = ref(0)
const image = computed(() => list.value[index.value])
const invalid = computed(() => list.value.some((item) => item.invalid))
const urls = (a?: string, b?: string) => [...new Set([a, b].filter((u): u is string => Boolean(u)))]
const thumbnails = computed(() => urls(image.value?.thumbnail, image.value?.url))
const details = computed(() => multi.value ? urls(image.value?.url, image.value?.thumbnail) : thumbnails.value)
const thumbnailSrc = computed(() => thumbnails.value[thumbAttempt.value])
const detailSrc = computed(() => details.value[detailAttempt.value])

watch(() => props.isOpen, (value) => { open.value = Boolean(value) })
watch(() => list.value.length, (length) => { index.value = Math.min(index.value, Math.max(0, length - 1)) })
watch(() => [image.value?.url, image.value?.thumbnail], () => { thumbAttempt.value = detailAttempt.value = 0 })
</script>

<template>
  <Dialog v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child><button type="button" class="cursor-pointer"><slot name="trigger" /></button></DialogTrigger>
    <div v-else :class="twMerge('relative flex w-28 items-center justify-center rounded-xl bg-surface-container-high', square && 'aspect-square', $attrs.class as string)">
      <template v-if="thumbnailSrc || detailSrc || $slots.thumbnail">
        <DialogTrigger v-if="disableControls" as-child>
          <button type="button" aria-label="Preview image" class="m3-focus-ring absolute inset-0 cursor-pointer rounded-xl hover:bg-scrim/12" />
        </DialogTrigger>
        <div v-else class="absolute inset-0 flex items-center justify-center gap-2 rounded-xl bg-scrim/12 opacity-0 transition-opacity duration-100 hover:opacity-100 focus-within:opacity-100">
          <DialogTrigger as-child>
            <IconButton variant="filled" class="bg-info text-on-info" type="button" ariaLabel="Preview image"><Icon size="lg" name="eye" /></IconButton>
          </DialogTrigger>
          <slot name="overlay-actions" />
        </div>
      </template>
      <slot v-if="$slots.thumbnail" name="thumbnail" />
      <img v-else-if="thumbnailSrc" class="h-full w-full rounded-xl object-cover" :src="thumbnailSrc" :alt="image?.alt ?? ''" @error="thumbAttempt++" />
      <slot v-else-if="!invalid" name="empty"><Icon :name="emptyIcon ?? 'user'" size="lg" /></slot>
    </div>
    <p v-if="invalid && !open" role="alert" class="text-sm text-error">Invalid asset value.</p>
    <DialogContent class="flex w-full min-w-0 max-h-[95vh] max-w-screen-lg items-center justify-center bg-transparent p-4 shadow-none">
      <DialogTitle class="sr-only">Image preview</DialogTitle>
      <DialogDescription class="sr-only">Preview selected image.</DialogDescription>
      <div class="relative">
        <button type="button" data-testid="image-preview-close" aria-label="Close image preview" class="absolute right-4 top-4 z-10 text-on-surface" @click="open = false"><Icon name="close" /></button>
        <slot v-if="$slots.preview" name="preview" />
        <img v-else-if="detailSrc" class="max-h-[85vh] rounded-xl object-scale-down" :src="detailSrc" :alt="image?.alt ?? ''" @error="detailAttempt++" />
        <div v-else class="flex size-60 items-center justify-center rounded-xl bg-surface-container-high text-muted">
          <p v-if="image?.invalid" :role="open ? 'alert' : undefined" class="text-error">Invalid asset value.</p>
          <Icon v-else :name="emptyIcon ?? 'user'" size="lg" />
        </div>
        <div v-if="$slots.caption" class="absolute bottom-4 left-4 max-w-[calc(100%-2rem)] rounded-xl bg-scrim/18 px-4 py-2 text-sm text-white break-words">
          <slot name="caption" />
        </div>
        <div v-if="list.length > 1" class="absolute bottom-4 left-4 right-4 flex items-center justify-between">
          <IconButton variant="filled" type="button" :disabled="index === 0" ariaLabel="Previous image" @click="index--"><Icon name="arrow-left-s" /></IconButton>
          <span class="text-white">{{ index + 1 }} / {{ list.length }}</span>
          <IconButton variant="filled" type="button" :disabled="index >= list.length - 1" ariaLabel="Next image" @click="index++"><Icon name="arrow-right-s" /></IconButton>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
