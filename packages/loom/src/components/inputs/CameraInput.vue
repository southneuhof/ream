<script setup lang="ts" generic="TMode extends FileInputMode = 'asset'">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { CameraInputProps, FileInputMode, FileInputModelValue } from './fileInput.types'
import { canvasFile, useFileControl, useFileObjectUrls } from './useFileAcquisition'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import Loader from '../base/Loader.vue'
import BaseInput from './BaseInput.vue'

const props = defineProps<CameraInputProps<TMode>>()
const modelValue = defineModel<FileInputModelValue<TMode, false>>()
const emit = defineEmits<{ 'validation:touch': []; 'validation:error': [message: string | undefined] }>()
const { controller, mode } = useFileControl<TMode, false>({
  props, model: modelValue, imageOnly: true, emit, report: (message) => emit('validation:error', message),
})
const { pending, pendingRows, inputError, invalidModel } = controller
const isCameraOpen = ref(false)
const isPhotoTaken = ref(false)
const cameraLoading = ref(false)
const camera = ref<HTMLVideoElement>()
const canvas = ref<HTMLCanvasElement>()
const canvasSize = ref({ width: 450, height: 338 })
const objectUrl = useFileObjectUrls(() => controller.values.value.filter((value) => value instanceof File))
const image = computed(() => {
  const value = controller.values.value[0]
  return value && ('kind' in value ? controller.assetPreview(value)?.imageURL : objectUrl(value))
})
let generation = 0
let activeVideo: HTMLVideoElement | undefined
let stream: MediaStream | undefined
const stop = (media: MediaStream) => media.getTracks().forEach((track) => track.stop())

function closeCamera() {
  generation++
  if (stream) stop(stream)
  if (activeVideo) activeVideo.srcObject = null
  stream = activeVideo = undefined
  isCameraOpen.value = cameraLoading.value = isPhotoTaken.value = false
}

async function openCamera() {
  if (props.disabled || !controller.canAdd.value) return
  const owner = ++generation
  isCameraOpen.value = cameraLoading.value = true
  try {
    const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
    const video = camera.value
    if (generation !== owner || !video) return stop(media)
    stream = media
    activeVideo = video
    video.srcObject = media
    const settings = media.getVideoTracks()[0]?.getSettings()
    canvasSize.value = { width: settings?.width || 450, height: settings?.height || 338 }
  } catch (error) {
    if (generation === owner) controller.reportError(error)
  } finally {
    if (generation === owner) cameraLoading.value = false
  }
}
function takePhoto() {
  const source = camera.value
  const target = canvas.value
  const context = target?.getContext('2d')
  if (!source || !target || !context) return controller.reportError('The camera image could not be captured.')
  context.drawImage(source, 0, 0, target.width, target.height)
  isPhotoTaken.value = true
}
function retakePhoto() {
  closeCamera()
  void openCamera()
}
function commitPhoto() {
  const target = canvas.value
  if (!target) return controller.reportError('The camera image could not be captured.')
  void controller.acquireFile(() => canvasFile(target, 'capture.png', 'The camera image could not be exported.'))
  closeCamera()
}
function clearValue() {
  closeCamera()
  controller.clear()
}

watch([modelValue, mode, () => props.disabled], closeCamera, { flush: 'sync' })
onBeforeUnmount(closeCamera)
</script>

<template>
  <BaseInput :label="label" :helper-message="helperMessage" :error="props.error || inputError" :disabled="disabled" :required="required" v-slot="{ controlBindings }">
    <div class="flex flex-row gap-4">
      <img v-if="image" :src="image" class="h-36 w-36 rounded-xl bg-surface-container-highest object-scale-down" />
      <div class="flex flex-col items-center justify-center gap-2">
        <Dialog :open="isCameraOpen" @update:open="(value) => value ? openCamera() : closeCamera()">
          <DialogTrigger as-child>
            <Button v-bind="controlBindings" type="button" :disabled="props.disabled || invalidModel || pending">
              <template #leading><Icon :name="image ? 'refresh' : 'camera'" /></template>
              {{ image ? 'Retake photo' : 'Open camera' }}
            </Button>
          </DialogTrigger>
          <DialogContent show-close class="w-full min-w-0 max-w-6xl max-h-[95vh]">
            <DialogHeader><DialogTitle>Camera</DialogTitle><DialogDescription class="sr-only">Capture a photo.</DialogDescription></DialogHeader>
            <div class="flex h-full w-full flex-col items-center gap-4">
              <Loader v-if="cameraLoading" />
              <video v-show="!isPhotoTaken" ref="camera" class="max-w-full" :width="canvasSize.width" :height="canvasSize.height" autoplay playsinline />
              <canvas v-show="isPhotoTaken" ref="canvas" class="max-w-full" :width="canvasSize.width" :height="canvasSize.height" />
              <div class="flex w-full flex-row justify-center gap-2">
                <IconButton v-if="!isPhotoTaken" type="button" ariaLabel="Take photo" :disabled="props.disabled || pending" @click="takePhoto" variant="tonal" class="aspect-square h-12 w-12"><Icon name="camera" /></IconButton>
                <IconButton v-else type="button" ariaLabel="Retake photo" :disabled="props.disabled || pending" @click="retakePhoto" variant="tonal" class="aspect-square h-12 w-12"><Icon name="refresh" /></IconButton>
                <IconButton v-if="isPhotoTaken" type="button" ariaLabel="Save photo" :disabled="props.disabled || pending" @click="commitPhoto" variant="tonal" :class="!(props.disabled || pending) && 'bg-success-container text-on-success-container'" class="aspect-square h-12 w-12"><Icon name="check" /></IconButton>
              </div>
            </div>
          </DialogContent>
        </Dialog>
        <Button v-if="image || inputError || invalidModel" type="button" :disabled="props.disabled" @click="clearValue" class="w-full" variant="tonal">
          <template #leading><Icon name="delete-bin" /></template>
          Remove photo
        </Button>
      </div>
      <div v-if="pending" class="flex flex-col items-center justify-center gap-2">
        <Loader />
        <p role="status">Processing photo</p>
        <Button v-for="row in pendingRows" :key="row.id" type="button" variant="text" :disabled="props.disabled" @click="controller.remove(row.id)">Cancel</Button>
      </div>
    </div>
  </BaseInput>
</template>
