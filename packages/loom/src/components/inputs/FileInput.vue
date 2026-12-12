<script setup lang="ts" generic="TMode extends FileInputMode = 'asset', TMulti extends boolean = false">
import { computed } from 'vue'
import { MIME_TYPE_NAMES } from '@southneuhof/utilities/object'
import FileComponent from '../utils/FileComponent.vue'
import Icon from '../base/Icon.vue'
import { Button, IconButton, Menu, MenuContent, MenuItem, MenuTrigger, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import type { FileInputMode, FileInputModelValue, FileInputProps } from './fileInput.types'
import { progressPercentage, useUploadInput } from './useFileAcquisition'
import { useFieldAttrs } from './useFieldAttrs'
import FileManagerPickerDialog from '../../file-manager/FileManagerPickerDialog.vue'

defineOptions({ inheritAttrs: false })

const props = defineProps<FileInputProps<TMode, TMulti>>()
const modelValue = defineModel<FileInputModelValue<TMode, TMulti>>()
const emit = defineEmits<{ 'validation:touch': []; 'validation:error': [message: string | undefined] }>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const {
  controller, fileInput, dropZone, isOverDropZone, handleInputChange, multi, acceptTypes, maxFileSize, canAdd, canBrowse, pickerOpen,
  openDevicePicker, openFileManager,
} = useUploadInput({
  props,
  model: modelValue,
  emit, report: (message) => emit('validation:error', message),
})
const { rows, inputError, invalidModel } = controller
const uiDefaults = useFrameworkUiDefaults()
const acceptTypesPretty = computed(() => acceptTypes.value.map((type) => MIME_TYPE_NAMES[type] ?? type))

const stageLabels = { reading: 'Preparing', processing: 'Processing', uploading: 'Uploading' }
const displayRows = computed(() => rows.value.map((row) => row.kind === 'pending' ? { ...row, percent: progressPercentage(row.progress) } : row))
</script>

<template>
  <BaseInput v-bind="fieldProps()" :error="props.error || inputError" v-slot="{ controlBindings }">
    <input v-bind="{ ...nativeAttrs(), ...controlBindings, required: false }" ref="fileInput" type="file" hidden
      :disabled="props.disabled || !canAdd" :multiple="multi" :accept="acceptTypes.join(',') || undefined" @change="handleInputChange" />
    <div class="flex flex-col gap-4">
      <div v-if="rows.length" class="flex flex-wrap items-center gap-4">
        <template v-for="row in displayRows" :key="row.id">
          <FileComponent v-if="row.kind === 'value'"
            :asset="'kind' in row.value ? row.value : undefined" :filename="'kind' in row.value ? undefined : row.value.name"
            :action="props.disabled ? undefined : { label: uiDefaults.removeLabel, action: () => controller.remove(row.id) }" />
          <div v-else-if="row.kind === 'pending'" v-bind="{ 'data-upload-id': row.id, 'data-testid': 'file-upload-progress' }"
            class="relative flex max-w-max overflow-hidden rounded-md bg-surface-container p-4">
            <div class="absolute inset-y-0 left-0 bg-surface-container-high transition-[width] duration-200"
              :class="row.percent == null ? 'w-2/5 animate-pulse' : ''" :style="row.percent == null ? undefined : { width: `${row.percent}%` }" />
            <div class="relative flex items-center gap-4">
              <Icon name="file" />
              <div class="flex flex-col gap-1">
                <div class="text-sm">{{ row.file?.name ?? (row.stage === 'reading' ? 'Preparing file' : 'Selected file') }}</div>
                <p role="status" aria-live="polite" class="text-sm text-on-surface-variant">
                  {{ stageLabels[row.stage] }}<span v-if="row.percent != null"> {{ row.percent }}%</span>
                </p>
              </div>
              <IconButton variant="filled" type="button" tone="error" ariaLabel="Remove pending upload" :disabled="props.disabled" @click="controller.remove(row.id)">
                <Icon name="delete-bin" />
              </IconButton>
            </div>
          </div>
          <Button v-else type="button" variant="text" tone="error" :disabled="props.disabled" @click="controller.clearInvalid">Remove invalid value</Button>
        </template>
      </div>
      <Button v-if="inputError || invalidModel" type="button" variant="text" :disabled="props.disabled" @click="controller.clear">
        Clear file selection
      </Button>
      <div v-if="canAdd && (multi || rows.length === 0)" class="flex flex-col gap-2">
        <div ref="dropZone" :data-dragging="isOverDropZone" :class="{ 'outline-primary/[33%]': isOverDropZone }"
          class="m3-state-layer flex w-full flex-col items-center justify-center gap-4 rounded-md py-8 outline-dashed outline-2 outline-outline-variant">
          <div v-if="!isOverDropZone" class="flex flex-row items-center gap-4">
            <div class="text-black-light font-bold">Drop files here</div>
            <Menu>
              <MenuTrigger as-child :disabled="props.disabled || !canAdd">
                <Button type="button" :disabled="props.disabled || !canAdd">
                  <template #leading><Icon name="add-circle" /></template>
                  <div>Choose file source</div>
                </Button>
              </MenuTrigger>
              <MenuContent align="start" :side-offset="4">
                <MenuItem :disabled="props.disabled || !canAdd" @select="openDevicePicker">
                  <template #leading><Icon name="upload-cloud" size="sm" /></template>
                  Upload from device
                </MenuItem>
                <MenuItem v-if="canBrowse" :disabled="props.disabled || !canAdd" @select="openFileManager">
                  <template #leading><Icon name="folder-2" size="sm" /></template>
                  Choose from file manager
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
          <div v-else class="flex flex-col items-center justify-center gap-4">
            <div><Icon name="upload-cloud" /></div>
            <div class="text-black-light font-bold">Release to upload</div>
          </div>
        </div>
        <TooltipProvider :delay-duration="300">
          <Tooltip>
            <TooltipTrigger as-child>
              <div class="flex items-center gap-1 text-muted"><Icon name="information" size="xs" fill /> <p class="text-sm">Accepted files</p></div>
            </TooltipTrigger>
            <TooltipContent>
              <p v-if="acceptTypes.length">File types: {{ acceptTypesPretty.join(', ') }}</p>
              <p>Maximum file size: {{ maxFileSize }}MB</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  </BaseInput>
  <FileManagerPickerDialog v-if="canBrowse" v-model:open="pickerOpen" title="Choose file" :acquire="controller.acquireStoredAsset" />
</template>
