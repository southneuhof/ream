import { computed, nextTick, onBeforeUnmount, ref, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { ExportDocument } from '@southneuhof/spool'
import type { ExportControls, ExportFormat, ExportOptions } from './contracts'

const defaultExportStyles: NonNullable<ExportOptions['styles']> = {
  mode: 'isolated',
  css: ':root{color-scheme:light}body{background:white;color:black;font:12px Arial,sans-serif}.loom-export-document,.loom-export-document *{background:transparent!important;color:black!important;box-shadow:none!important}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999!important;padding:4px 6px;vertical-align:top;text-align:start}th{font-weight:bold}caption{text-align:start;font-weight:bold;margin-bottom:8px}',
}

export function useExport<TSnapshot extends { document: ExportDocument }>(options: {
  available: MaybeRefOrGetter<boolean>
  hasDownloads?: MaybeRefOrGetter<boolean>
  source?: MaybeRefOrGetter<unknown>
  configuration: MaybeRefOrGetter<ExportOptions>
  prepare(signal: AbortSignal): Promise<TSnapshot>
}) {
  const open = ref(false)
  const target = shallowRef<HTMLElement>()
  const snapshot = shallowRef<TSnapshot>()
  const renderDocument = ref(false)
  const pending = ref(0)
  const error = shallowRef<Error>()
  const configuration = shallowRef<ExportOptions>({})
  let controller = new AbortController()
  let queue = Promise.resolve()
  const formats = computed(() => toValue(options.configuration).formats ?? (['xlsx', 'pdf'] as const))
  const available = computed(() => toValue(options.available) && (formats.value.length > 0 || Boolean(toValue(options.hasDownloads))))
  const reportError = (cause: unknown) => { error.value = cause instanceof Error ? cause : new Error(String(cause)) }

  async function prepare(signal: AbortSignal, reload = false) {
    if (reload || snapshot.value === undefined) {
      const config = { ...toValue(options.configuration) }
      config.styles ??= config.component ? undefined : defaultExportStyles
      const prepared = await options.prepare(signal)
      signal.throwIfAborted()
      configuration.value = config
      snapshot.value = prepared
    }
    signal.throwIfAborted()
    return snapshot.value
  }
  async function prepareTarget(signal: AbortSignal) {
    renderDocument.value = true
    await nextTick()
    signal.throwIfAborted()
    if (target.value) return target.value
    return new Promise<HTMLElement>((resolve, reject) => {
      const cleanup = () => {
        stop()
        signal.removeEventListener('abort', onAbort)
        clearTimeout(timer)
      }
      const onAbort = () => {
        cleanup()
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error('[loom] Export template is not ready.'))
      }, 10000)
      const stop = watch(
        target,
        el => {
          if (!el) return
          cleanup()
          resolve(el)
        },
        { flush: 'post' },
      )
      signal.addEventListener('abort', onAbort, { once: true })
    })
  }
  function run(operation: (signal: AbortSignal) => Promise<void> | void): Promise<void> {
    if (!available.value) return Promise.resolve()
    const { signal } = controller
    pending.value += 1
    return (queue = queue.then(async () => {
      try {
        if (signal.aborted || !available.value) return
        error.value = undefined
        await operation(signal)
      } catch (cause) {
        if (!signal.aborted) reportError(cause)
      } finally {
        if (!signal.aborted) pending.value--
      }
    }))
  }
  const output = (format: ExportFormat) => (!formats.value.includes(format) ? Promise.resolve() : run(async signal => {
    const { document } = await prepare(signal)
    const { downloadXlsx, print } = await import('@southneuhof/spool')
    signal.throwIfAborted()
    const { orientation, filename, styles, component } = configuration.value
    if (format === 'pdf') await print({ target: await prepareTarget(signal), orientation, title: filename, styles, signal })
    else await downloadXlsx(component ? await prepareTarget(signal) : document, { orientation, filename, styles, signal })
  }))
  const openPreview = () => run(async signal => {
    await prepare(signal, true)
    await prepareTarget(signal)
    open.value = true
  })
  const controls = computed<ExportControls>(() => ({
    available: available.value, disabled: pending.value > 0 || !available.value, pending: pending.value > 0,
    error: error.value, formats: formats.value, openPreview, printPdf: () => output('pdf'), downloadXlsx: () => output('xlsx'), runDownload: run,
  }))

  watch([() => (available.value ? toValue(options.source) : undefined), available], () => {
    controller.abort()
    controller = new AbortController()
    queue = Promise.resolve()
    pending.value = 0
    snapshot.value = undefined
    renderDocument.value = false
    error.value = undefined
    if (!available.value) open.value = false
    else if (open.value) void openPreview()
  }, { deep: true })
  onBeforeUnmount(() => controller.abort())
  return { controls, open, target, snapshot: computed(() => (renderDocument.value ? snapshot.value : undefined)), configuration, reportError }
}
export type ExportState<TSnapshot extends { document: ExportDocument }> = ReturnType<typeof useExport<TSnapshot>>
