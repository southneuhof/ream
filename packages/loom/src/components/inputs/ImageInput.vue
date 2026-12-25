<script setup lang="ts" generic="TMode extends FileInputMode = 'asset', TMulti extends boolean = false">
import { computed, defineAsyncComponent } from 'vue'
import { Button, IconButton } from '@southneuhof/loom-m3-vue'
import FileManagerPickerDialog from '../../file-manager/FileManagerPickerDialog.vue'
import ImagePreview from '../base/ImagePreview.vue'
import StatusChip from '../base/StatusChip.vue'
import Icon from '../base/Icon.vue'
import Loader from '../base/Loader.vue'
import BaseInput from './BaseInput.vue'
import UploadSourceMenu from './UploadSourceMenu.vue'
import type { FileInputMode, FileInputModelValue, ImageInputProps } from './fileInput.types'
import { useFileObjectUrls, useUploadInput, type FileInputRow } from './useFileInputController'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const Draggable = defineAsyncComponent(() => import('vuedraggable'))
const props = defineProps<ImageInputProps<TMode, TMulti>>()
const modelValue = defineModel<FileInputModelValue<TMode, TMulti>>()
const emit = defineEmits<{ 'validation:touch': []; 'validation:error': [message: string | undefined] }>()
const {
  controller, fileInput, dropZone, isOverDropZone, handleInputChange, handleDrop, multi, acceptTypes, maxFileSize, showSource, pendingRows, canChoose, canBrowse, pickerOpen, sourceActions,
} = useUploadInput({ props, model: modelValue, imageOnly: true, emit })
const { rows, inputError, invalidModel, pending } = controller
const imageRows = computed<Extract<FileInputRow, { kind: 'value' }>[]>({
  get: () => rows.value.filter((row): row is Extract<FileInputRow, { kind: 'value' }> => row.kind === 'value'),
  set: (next) => controller.reorder(next.map((row) => row.id)),
})
const objectUrl = useFileObjectUrls(() => controller.values.value.filter((value) => value instanceof File))
const allowMove = () => !props.disabled && !invalidModel.value && !pending.value && multi.value
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" :error="props.error || inputError" v-slot="{ controlBindings }">
    <div class="flex flex-col gap-4">
      <Button v-if="invalidModel" type="button" variant="text" tone="error" :disabled="props.disabled" @click="controller.clearInvalid">Remove invalid value</Button>
      <Button v-else-if="inputError" type="button" variant="text" :disabled="props.disabled" @click="controller.clear">Clear image selection</Button>
      <div class="flex flex-col gap-2">
        <div v-if="!disableInformation && (multi || !imageRows.length)" class="flex flex-col gap-2">
          <div class="font-bold text-tertiary">Upload image</div>
          <div class="text-sm text-muted">Maximum file size {{ maxFileSize }} MB<span v-if="limit !== undefined"> · Up to {{ limit }} images</span></div>
          <StatusChip v-if="additionalInfo" color="info">{{ additionalInfo }}</StatusChip>
        </div>
        <div class="flex flex-row items-center gap-4">
          <Draggable v-if="imageRows.length" v-model="imageRows" :move="allowMove" item-key="id" class="flex flex-row items-center gap-4">
            <template #item="{ element }">
              <div class="m3-state-layer w-fit cursor-move rounded-xl" @dragover.prevent @drop="handleDrop">
                <ImagePreview :image-u-r-l="'kind' in element.value ? undefined : objectUrl(element.value)" :asset="'kind' in element.value ? element.value : undefined" class="h-40 w-40">
                  <template #overlay-actions>
                    <IconButton variant="filled" tone="error" ariaLabel="Remove image" :disabled="props.disabled || invalidModel" type="button" @click="controller.remove(element.id)"><Icon name="delete-bin" /></IconButton>
                  </template>
                  <template #caption>{{ element.value.name }}</template>
                </ImagePreview>
              </div>
            </template>
          </Draggable>
          <div v-for="row in pendingRows" :key="row.id" class="relative flex h-40 w-40 flex-col items-center justify-center gap-2 rounded-xl outline-dashed outline-2 outline-outline">
            <Loader />
            <p role="status" aria-live="polite" class="text-xs">{{ row.stage === 'uploading' ? 'Uploading...' : 'Processing...' }}</p>
            <span v-if="row.percent != null" class="text-xs">{{ row.percent }}%</span>
            <IconButton variant="filled" type="button" tone="error" ariaLabel="Remove pending image" :disabled="props.disabled" @click="controller.remove(row.id)"><Icon name="delete-bin" /></IconButton>
          </div>
          <UploadSourceMenu v-if="showSource" :trigger-disabled="props.disabled || invalidModel" :can-choose="canChoose" :actions="sourceActions">
            <button ref="dropZone" type="button" :disabled="props.disabled" aria-label="Choose image source"
              class="m3-state-layer relative flex h-40 w-40 items-center justify-center rounded-xl outline-dashed outline-2 outline-outline-variant"
              :data-dragging="isOverDropZone" :class="{ 'outline-primary/[33%]': isOverDropZone }" @dragover.prevent>
              <Icon name="image-add" size="2xl" class="text-on-surface" />
              <div v-if="pending" class="absolute inset-0 rounded-xl bg-surface-container-high/50" />
            </button>
          </UploadSourceMenu>
          <input v-bind="nativeAttrs($attrs, { ...controlBindings, required: false })" ref="fileInput" type="file" hidden
            :disabled="!canChoose" :multiple="multi" :accept="acceptTypes.join(',') || undefined" @change="handleInputChange" />
        </div>
      </div>
    </div>
  </BaseInput>
  <FileManagerPickerDialog v-if="canBrowse" v-model:open="pickerOpen" title="Choose image"
    :accept="(asset) => asset.kind === 'file' && Boolean(asset.mimeType?.startsWith('image/'))" :acquire="controller.acquireStoredAsset" />
</template>
