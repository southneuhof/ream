import { computed, inject, onBeforeUnmount, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import { useDropZone } from '@vueuse/core'
import type { MaybePromise, UploadProgress } from '../../contracts'
import { useAssetAdapter, type AssetValue } from '../../assets/index'
import { useOptionalFileManager } from '../../file-manager/index'
import { resourceRuntimeKey } from '../../runtime'
import { equalValue } from '../../forms/draft'
import { useFormInputPending } from '../core/useFormInputState'
import type { FileInputMode, FileInputModelValue, FileInputProps } from './fileInput.types'

type Value = File | AssetValue
type ValueRow = { id: string; kind: 'value'; value: Value }
type PendingRow = { id: string; kind: 'pending'; file?: File; stage: 'reading' | 'processing' | 'uploading'; progress?: UploadProgress }
export type FileInputRow = ValueRow | PendingRow | { id: string; kind: 'invalid' }

export interface FileControlOptions<TMode extends FileInputMode, TMulti extends boolean> {
  props: FileInputProps<TMode, TMulti>
  model: Ref<FileInputModelValue<TMode, TMulti> | undefined>
  imageOnly?: boolean
  defaultAccept?: readonly string[]
  defaultMaxSize?: number
  emit: { (event: 'validation:touch'): void; (event: 'validation:error', message: string | undefined): void }
}

const imageExt = /\.(avif|bmp|gif|heic|heif|jpe?g|png|svg|tiff?|webp)$/i
const isImage = (name: string, mime?: string) => Boolean(mime?.toLowerCase().startsWith('image/') || imageExt.test(name))

export function useFileInputController<TMode extends FileInputMode, TMulti extends boolean>({
  props, model, emit, imageOnly, defaultAccept = imageOnly ? ['image/*'] : [], defaultMaxSize = 10,
}: FileControlOptions<TMode, TMulti>) {
  const mode = computed(() => props.mode ?? 'asset')
  const multi = computed(() => props.multi ?? false)
  const acceptTypes = computed(() => props.accept ?? defaultAccept)
  const maxFileSize = computed(() => props.maxSize ?? defaultMaxSize)
  const assets = useAssetAdapter({ optional: true })
  const data = inject(resourceRuntimeKey, undefined)?.adapters.data
  const beginInput = useFormInputPending()
  const rows = ref<FileInputRow[]>([])
  const inputError = ref<string>()
  const invalidModel = computed(() => rows.value.some((row) => row.kind === 'invalid'))
  const values = computed(() => rows.value.flatMap((row) => row.kind === 'value' ? [row.value] : []))
  const pendingRows = computed(() => rows.value.filter((row) => row.kind === 'pending'))
  const pending = computed(() => pendingRows.value.length > 0)
  const operations = new Map<string, () => void>()
  let sequence = 0, modelError: string | undefined, target: Value[] = []

  const id = () => `file-input-${++sequence}`
  const valueRow = (value: Value, rowId = id()): ValueRow => ({ id: rowId, kind: 'value', value })
  const assetAdapter = () => { if (!assets) throw new Error('[loom] ASSET_ADAPTER_REQUIRED'); return assets }
  if (mode.value === 'asset') assetAdapter()

  const setError = (message?: string) => { inputError.value = message; emit('validation:error', message) }
  function reportError(reason: unknown) {
    let message = reason instanceof Error ? reason.message : (reason && typeof reason === 'object' && 'message' in reason && typeof reason.message === 'string' ? reason.message : String(reason))
    if (mode.value === 'asset' && data) try { message = data.normalizeError(reason).message || message } catch {}
    setError(message)
  }
  function check(item: File | Pick<AssetValue, 'name' | 'mimeType' | 'size'>) {
    const mimeType = item instanceof File ? item.type : item.mimeType
    if (imageOnly && !isImage(item.name, mimeType)) throw new Error('Choose an image file.')
    const accept = acceptTypes.value, mime = mimeType?.trim().toLowerCase() ?? ''
    if (accept.length && !accept.some((entry) => {
      const p = entry.trim().toLowerCase()
      return p.startsWith('.') ? item.name.toLowerCase().endsWith(p) : p.endsWith('/*') ? mime.startsWith(p.slice(0, -1)) || (p === 'image/*' && isImage(item.name, mimeType)) : mime === p
    })) throw new Error(`The selected file type is not accepted. Choose ${accept.join(', ')}.`)
    if (item.size !== undefined && item.size > maxFileSize.value * 1_000_000) throw new Error(`The file exceeds the ${maxFileSize.value} MB limit.`)
  }
  function write() {
    target = values.value
    model.value = (multi.value ? target : target[0] ?? null) as FileInputModelValue<TMode, TMulti>
    if (inputError.value !== undefined) emit('validation:error', inputError.value)
    emit('validation:touch')
  }
  const removeRow = (rowId: string) => { rows.value = rows.value.filter((row) => row.id !== rowId) }
  const cancelAll = () => { for (const cancel of operations.values()) cancel() }

  function start(run: (signal: AbortSignal, row: PendingRow) => Promise<Value | undefined>, file?: File) {
    const row = reactive<PendingRow>({ id: id(), kind: 'pending', stage: file ? 'processing' : 'reading', file })
    const controller = new AbortController(), { signal } = controller, release = beginInput()
    const finish = (cancel = false) => {
      if (!operations.delete(row.id)) return
      if (cancel) controller.abort()
      if (cancel || rows.value.some((item) => item.id === row.id && item.kind === 'pending')) removeRow(row.id)
      release()
    }
    const cancelled = new Promise<false>((resolve) => { operations.set(row.id, () => { finish(true); resolve(false) }) })
    rows.value = [...rows.value, row]
    return Promise.race([cancelled, (async () => {
      try {
        const value = await run(signal, row)
        if (!value || signal.aborted) return false
        const next = valueRow(value, row.id)
        rows.value = multi.value ? rows.value.map((item) => item.id === row.id ? next : item) : [next]
        write()
        return true
      } catch (error) { if (!signal.aborted) reportError(error); return false } finally { finish() }
    })()])
  }

  function processFile(source: File | ((signal: AbortSignal) => MaybePromise<File>)) {
    const local = mode.value === 'file', { destination, upload, transform } = props
    return start(async (signal, row) => {
      let file = typeof source === 'function' ? await source(signal) : source
      if (signal.aborted) return
      if (typeof source === 'function') check(file)
      if (transform) {
        row.file = file; row.stage = 'processing'
        file = await transform(file, { signal })
        if (signal.aborted) return
        if (!(file instanceof File)) throw new Error('The transform must return a File.')
        check(file)
      }
      if (local) return file
      const adapter = assetAdapter()
      row.file = file; row.stage = 'uploading'
      const uploaded = await (upload ?? adapter.upload)(file, { destination, signal, onProgress: (p) => { row.progress = p } })
      if (signal.aborted) return
      const asset = adapter.read(uploaded)
      if (!asset) throw new Error('The upload returned an invalid asset.')
      check(asset)
      return asset
    }, typeof source === 'function' ? undefined : source)
  }

  const idle = () => !invalidModel.value && (multi.value || !pending.value)
  const capacity = () => (props.limit ?? Infinity) - (multi.value ? values.value.length + pendingRows.value.length : 0)
  const canAdd = computed(() => idle() && capacity() >= 1)

  function acceptFiles(files: readonly File[]) {
    if (props.disabled || !idle() || !files.length) return
    try {
      if (!multi.value && files.length > 1) throw new Error('Select one file at a time.')
      if (files.length > capacity()) throw new Error(`Select no more than ${props.limit} files.`)
      files.forEach(check)
    } catch (error) { return reportError(error) }
    setError()
    if (mode.value === 'file' && !props.transform) { rows.value = [...(multi.value ? rows.value : []), ...files.map((f) => valueRow(f))]; write() }
    else files.forEach((f) => void processFile(f))
  }
  const acquireFile = (acquire: (signal: AbortSignal) => MaybePromise<File>) =>
    props.disabled || !canAdd.value ? Promise.resolve(false) : (setError(), processFile(acquire))

  function acquireStoredAsset(acquire: () => MaybePromise<unknown>) {
    if (props.disabled || mode.value !== 'asset' || !idle()) return Promise.resolve(false)
    if (capacity() < 1) { setError(`Select no more than ${props.limit} files.`); return Promise.resolve(false) }
    setError()
    return start(async (signal) => {
      const value = await acquire()
      if (signal.aborted || props.disabled) return
      const asset = assetAdapter().read(value)
      if (!asset) throw new Error('Invalid asset value.')
      check(asset); return asset
    })
  }
  function remove(rowId: string) {
    if (props.disabled || invalidModel.value) return
    const cancel = operations.get(rowId)
    if (cancel) return cancel()
    if (rows.value.some((row) => row.id === rowId)) { removeRow(rowId); write() }
  }
  function clear(invalidOnly = false) {
    if (props.disabled) return
    cancelAll()
    rows.value = invalidOnly ? rows.value.filter((row) => row.kind !== 'invalid') : []
    modelError = undefined; setError(); write()
  }
  function reorder(ids: readonly string[]) {
    if (props.disabled || invalidModel.value || pending.value || !multi.value) return
    const byId = new Map(rows.value.map((row) => [row.id, row]))
    const next = ids.flatMap((rowId) => byId.get(rowId) ?? [])
    if (new Set(next).size === rows.value.length && next.length === rows.value.length) { rows.value = next; write() }
  }
  function syncModel(value: unknown) {
    const parsed: Value[] = [], local = mode.value === 'file'
    let error: string | undefined
    try {
      if (value != null && Array.isArray(value) !== multi.value) error = multi.value ? 'This field requires an array value.' : 'This field requires one value.'
      else if (value != null) {
        for (const candidate of Array.isArray(value) ? value : [value]) {
          const item = local ? (candidate instanceof File ? candidate : null) : assetAdapter().read(candidate)
          if (item && (!imageOnly || isImage(item.name, item instanceof File ? item.type : item.mimeType))) parsed.push(item)
          else error = local ? 'The value does not match file mode.' : 'Invalid asset value.'
        }
      }
    } catch (cause) { error = cause instanceof Error ? cause.message : String(cause); parsed.length = 0 }
    if (error === modelError && equalValue(parsed, target)) return
    cancelAll(); target = parsed; modelError = error
    rows.value = parsed.map((item) => valueRow(item))
    if (error) rows.value.push({ id: id(), kind: 'invalid' })
    setError(error)
  }

  watch(model, syncModel, { immediate: true, flush: 'sync' })
  watch([mode, multi, acceptTypes, maxFileSize, () => props.limit, () => props.transform, () => props.upload, () => props.destination], () => {
    cancelAll(); if (!modelError) setError(); syncModel(model.value)
  }, { flush: 'sync' })
  watch(() => props.error, (next, prev) => { if (prev && !next) inputError.value = undefined }, { flush: 'sync' })
  onBeforeUnmount(cancelAll)

  return {
    mode, multi, acceptTypes, maxFileSize, rows, values, pendingRows, pending, canAdd, inputError, invalidModel,
    acceptFiles, acquireFile, acquireStoredAsset, remove, clear: () => clear(), clearInvalid: () => clear(true), reorder, reportError,
    assetPreview: (asset: AssetValue) => assets?.preview(asset),
  }
}

export function useUploadInput<TMode extends FileInputMode, TMulti extends boolean>(options: FileControlOptions<TMode, TMulti>) {
  const fileManager = useOptionalFileManager()
  const controller = useFileInputController(options)
  const { mode, multi, acceptTypes, maxFileSize } = controller
  const canChoose = computed(() => !options.props.disabled && controller.canAdd.value)
  const showSource = computed(() => controller.canAdd.value && (multi.value || controller.rows.value.length === 0))
  const displayRows = computed(() => controller.rows.value.map((row) => row.kind === 'pending'
    ? { ...row, percent: row.progress?.total && row.progress.total > 0 ? Math.min(100, Math.max(0, Math.round((row.progress.loaded / row.progress.total) * 100))) : undefined }
    : row))
  const pendingRows = computed(() => displayRows.value.filter((row) => row.kind === 'pending'))
  const fileInput = ref<HTMLInputElement>(), dropZone = ref<HTMLElement>(), pickerOpen = ref(false)
  const { isOverDropZone } = useDropZone(dropZone, (files) => { if (files) controller.acceptFiles(files) })
  const canBrowse = computed(() => Boolean(fileManager) && mode.value === 'asset')
  const device = { label: 'Upload from device', icon: 'upload-cloud' as const, select: () => { if (canChoose.value) fileInput.value?.click() } }
  const manager = { label: 'Choose from file manager', icon: 'folder-2' as const, select: () => { if (canChoose.value && canBrowse.value) pickerOpen.value = true } }
  return {
    controller, fileInput, dropZone, isOverDropZone, multi, acceptTypes, maxFileSize, showSource, displayRows, pendingRows,
    canChoose, canBrowse, pickerOpen, sourceActions: computed(() => canBrowse.value ? [device, manager] : [device]),
    handleInputChange(event: Event) { const input = event.currentTarget as HTMLInputElement; controller.acceptFiles(Array.from(input.files ?? [])); input.value = '' },
    handleDrop(event: DragEvent) { event.preventDefault(); if (event.dataTransfer) controller.acceptFiles(Array.from(event.dataTransfer.files)) },
  }
}

export function useFileObjectUrls(files: () => readonly File[]) {
  const urls = shallowRef(new Map<File, string>())
  watch(files, (next) => {
    const current = new Map<File, string>()
    for (const file of new Set(next)) try { current.set(file, urls.value.get(file) ?? URL.createObjectURL(file)) } catch {}
    for (const [file, url] of urls.value) if (!current.has(file)) URL.revokeObjectURL(url)
    urls.value = current
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => { for (const url of urls.value.values()) URL.revokeObjectURL(url) })
  return (file: File) => urls.value.get(file)
}

export const canvasFile = (canvas: HTMLCanvasElement, name: string, error: string): Promise<File> =>
  new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error(error)), 'image/png'))
