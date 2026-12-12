<script setup lang="ts" generic="TMode extends FileInputMode = 'asset'">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { DrawingCanvasProps, FileInputMode, FileInputModelValue } from './fileInput.types'
import { canvasFile, useFileControl } from './useFileAcquisition'
import BaseInput from './BaseInput.vue'
import { IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import Loader from '../base/Loader.vue'

const props = defineProps<DrawingCanvasProps<TMode>>()
const modelValue = defineModel<FileInputModelValue<TMode, false>>()
const emit = defineEmits<{ 'validation:touch': []; 'validation:error': [message: string | undefined] }>()
const { controller } = useFileControl<TMode, false>({
  props, model: modelValue, imageOnly: true, defaultAccept: ['image/png'],
  emit, report: (message) => emit('validation:error', message),
})
const { values, pending, pendingRows, inputError, invalidModel } = controller
const canvas = ref<HTMLCanvasElement>()
const context = ref<CanvasRenderingContext2D>()
const currentDrawingMode = ref<'draw' | 'erase'>('draw')
const isDrawing = ref(false)
const hasUnsavedChanges = ref(false)
const saved = computed(() => values.value[0])
let cancelRestore: (() => void) | undefined

function clearPixels() {
  const target = canvas.value
  if (target) context.value?.clearRect(0, 0, target.width, target.height)
}

function restoreValue() {
  cancelRestore?.()
  const target = canvas.value
  const drawing = context.value
  const value = saved.value
  if (!target || !drawing) return
  if (!value || invalidModel.value) {
    clearPixels()
    return
  }
  const image = new Image()
  image.crossOrigin = 'anonymous'
  let url: string | undefined
  function release() {
    image.onload = image.onerror = null
    if (url) URL.revokeObjectURL(url)
    cancelRestore = undefined
  }
  cancelRestore = () => {
    release()
    image.src = ''
  }
  image.onerror = () => {
    release()
    controller.reportError('The selected image could not be loaded into the canvas.')
  }
  image.onload = () => {
    try {
      const check = document.createElement('canvas').getContext('2d')
      if (!check) throw new Error('The image cannot be exported from this canvas.')
      check.drawImage(image, 0, 0, 1, 1)
      check.getImageData(0, 0, 1, 1)
      clearPixels()
      drawing.drawImage(image, 0, 0, target.width, target.height)
      hasUnsavedChanges.value = false
    } catch (error) {
      controller.reportError(error)
    } finally {
      release()
    }
  }
  try {
    const source = 'kind' in value ? controller.assetPreview(value)?.imageURL : url = URL.createObjectURL(value)
    if (!source) throw new Error('The asset service did not return an image preview.')
    image.src = source
  } catch (error) {
    release()
    controller.reportError(error)
  }
}

function draw(event: PointerEvent) {
  const drawing = context.value
  if (!drawing || props.disabled || pending.value) return
  if (event.type === 'pointerdown') {
    cancelRestore?.()
    hasUnsavedChanges.value = isDrawing.value = true
    const target = event.currentTarget as HTMLCanvasElement
    target.setPointerCapture(event.pointerId)
    drawing.beginPath()
    drawing.moveTo(event.offsetX, event.offsetY)
  }
  if (!isDrawing.value) return
  drawing.lineTo(event.offsetX, event.offsetY)
  drawing.stroke()
}
function stopDrawing() {
  context.value?.closePath()
  isDrawing.value = false
}
function setMode(mode: 'draw' | 'erase') {
  if (props.disabled || !context.value) return
  context.value.globalCompositeOperation = mode === 'draw' ? 'source-over' : 'destination-out'
  currentDrawingMode.value = mode
}

async function saveImage() {
  const target = canvas.value
  if (!target) return controller.reportError('The drawing could not be exported.')
  if (await controller.acquireFile(() => canvasFile(target, 'drawing.png', 'The drawing could not be exported.'))) {
    hasUnsavedChanges.value = false
  }
}
function clearCanvas() {
  if (props.disabled) return
  cancelRestore?.()
  clearPixels()
  hasUnsavedChanges.value = false
  controller.clear()
}
onMounted(() => {
  const drawing = canvas.value?.getContext('2d')
  if (!drawing) return
  drawing.lineCap = 'round'
  drawing.strokeStyle = 'black'
  drawing.lineWidth = 2
  context.value = drawing
  restoreValue()
})
watch([saved, invalidModel, () => props.width, () => props.height], restoreValue, { flush: 'post' })
onBeforeUnmount(() => cancelRestore?.())
</script>

<template>
  <BaseInput v-bind="props" :error="props.error || inputError" v-slot="{ controlBindings }">
    <div class="flex max-w-fit flex-col gap-3 p-0.5">
      <div class="flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
        :class="hasUnsavedChanges ? 'bg-warning-container text-on-warning-container' : saved ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container-high text-on-surface-variant'">
        <Icon :name="saved && !hasUnsavedChanges ? 'check' : 'information'" size="base" />
        <span>{{ hasUnsavedChanges ? 'Unsaved drawing. Save to attach it.' : saved ? 'Drawing saved.' : 'Draw on the canvas, then save.' }}</span>
      </div>
      <canvas v-bind="controlBindings" ref="canvas" :width="width ?? 500" :height="height ?? 500" class="canvas-container touch-none rounded-lg border border-outline-variant bg-white"
        @pointerdown="draw" @pointermove="draw" @pointerup="stopDrawing" @pointercancel="stopDrawing" @pointerleave="stopDrawing" />
      <div class="flex items-center justify-between gap-3">
        <div class="flex gap-1.5">
          <IconButton v-for="mode in (['draw', 'erase'] as const)" :key="mode" type="button" :ariaLabel="mode === 'draw' ? 'Draw mode' : 'Erase mode'"
            :disabled="disabled || pending" :variant="currentDrawingMode === mode ? 'filled' : 'outlined'" @click="setMode(mode)">
            <Icon :name="mode === 'draw' ? 'edit' : 'eraser'" size="base" />
          </IconButton>
          <IconButton type="button" variant="standard" ariaLabel="Clear drawing" :disabled="disabled || pending" tone="error" @click="clearCanvas">
            <Icon name="delete-bin" size="base" />
          </IconButton>
        </div>
        <div class="flex items-center gap-2">
          <div v-for="row in pendingRows" :key="row.id" class="flex items-center gap-2">
            <Loader size="sm" />
            <p role="status" aria-live="polite" class="text-sm text-on-surface-variant">Processing drawing</p>
            <IconButton type="button" variant="standard" ariaLabel="Cancel pending drawing" :disabled="disabled" tone="error" @click="controller.remove(row.id)">
              <Icon name="close" size="base" />
            </IconButton>
          </div>
          <IconButton type="button" ariaLabel="Save drawing" :disabled="disabled || invalidModel || pending" :variant="hasUnsavedChanges || !saved ? 'filled' : 'outlined'" @click="saveImage">
            <Icon name="save" size="base" />
          </IconButton>
        </div>
      </div>
    </div>
  </BaseInput>
</template>
