import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { useDropZone } from '@vueuse/core'
import type { UploadProgress } from '../../contracts/upload'
import { useOptionalFileManager } from '../../file-manager/provider'
import type { FileInputMode, FileInputModelValue, FileInputProps } from './fileInput.types'
import { useFileInputController } from './useFileInputController'

type FileControlOptions<TMode extends FileInputMode, TMulti extends boolean> = {
  props: FileInputProps<TMode, TMulti>
  model: Ref<FileInputModelValue<TMode, TMulti> | undefined>
  imageOnly?: boolean
  defaultAccept?: readonly string[]
  emit: (event: 'validation:touch') => void
  report: (message: string | undefined) => void
}

export function useFileControl<TMode extends FileInputMode, TMulti extends boolean>(options: FileControlOptions<TMode, TMulti>) {
  const { props, model, imageOnly, defaultAccept = imageOnly ? ['image/*'] : [], emit, report } = options
  const mode = computed<FileInputMode>(() => props.mode ?? 'asset')
  const multi = computed(() => props.multi ?? false)
  const acceptTypes = computed(() => props.accept ?? defaultAccept)
  const maxFileSize = computed(() => props.maxSize ?? 10)
  const controller = useFileInputController({
    mode: () => mode.value, multi: () => multi.value, accept: () => acceptTypes.value, maxSize: () => maxFileSize.value,
    limit: () => props.limit, disabled: () => Boolean(props.disabled), imageOnly,
    destination: () => props.destination, transform: () => props.transform, upload: () => props.upload,
    modelValue: () => model.value, setModelValue: (value) => { model.value = value as FileInputModelValue<TMode, TMulti> },
    error: () => props.error, validationError: report, validationTouch: () => emit('validation:touch'),
  })
  return { controller, mode, multi, acceptTypes, maxFileSize }
}

export function useUploadInput<TMode extends FileInputMode, TMulti extends boolean>(options: FileControlOptions<TMode, TMulti>) {
  const { props } = options
  const fileManager = useOptionalFileManager()
  const { controller, mode, multi, acceptTypes, maxFileSize } = useFileControl(options)
  const canChoose = computed(() => !props.disabled && controller.canAdd.value)
  const fileInput = ref<HTMLInputElement>()
  const dropZone = ref<HTMLElement>()
  const { isOverDropZone } = useDropZone(dropZone, (files) => { if (files) controller.acceptFiles(files) })
  const canBrowse = computed(() => Boolean(fileManager) && mode.value === 'asset')
  const pickerOpen = ref(false)

  function handleInputChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    controller.acceptFiles(Array.from(input.files ?? []))
    input.value = ''
  }

  return {
    controller, fileInput, dropZone, isOverDropZone, handleInputChange, multi, acceptTypes, maxFileSize,
    canAdd: controller.canAdd, canBrowse, pickerOpen,
    handleDrop(event: DragEvent) {
      event.preventDefault()
      if (event.dataTransfer) controller.acceptFiles(Array.from(event.dataTransfer.files))
    },
    openDevicePicker: () => { if (canChoose.value) fileInput.value?.click() },
    openFileManager: () => { if (canChoose.value && canBrowse.value) pickerOpen.value = true },
  }
}

export function progressPercentage(progress?: UploadProgress): number | undefined {
  if (!progress?.total || progress.total <= 0) return undefined
  return Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)))
}

export function useFileObjectUrls(files: () => readonly File[]) {
  const urls = shallowRef(new Map<File, string>())
  watch(files, (next) => {
    const current = new Map<File, string>()
    for (const file of new Set(next)) {
      try {
        current.set(file, urls.value.get(file) ?? URL.createObjectURL(file))
      } catch {
        continue
      }
    }
    for (const [file, url] of urls.value) if (!current.has(file)) URL.revokeObjectURL(url)
    urls.value = current
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => { for (const url of urls.value.values()) URL.revokeObjectURL(url) })
  return (file: File) => urls.value.get(file)
}

export function canvasFile(canvas: HTMLCanvasElement, name: string, error: string): Promise<File> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(new File([blob], name, { type: 'image/png' }))
    else reject(new Error(error))
  }, 'image/png'))
}
