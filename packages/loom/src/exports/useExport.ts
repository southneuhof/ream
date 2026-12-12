import { computed, nextTick, onBeforeUnmount, ref, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { ExportDocument } from '@southneuhof/spool'
import type { ExportControls, ExportOptions, ExportFormat } from './contracts'

const defaultExportStyles: NonNullable<ExportOptions['styles']> = {
  mode: 'isolated',
  css: `
:root{color-scheme:light}
body{background:white;color:black;font:12px Arial,sans-serif}
.loom-export-document,.loom-export-document *{background:transparent!important;color:black!important;box-shadow:none!important}
table{border-collapse:collapse;width:100%}
th,td{border:1px solid #999!important;padding:4px 6px;vertical-align:top;text-align:start}
th{font-weight:bold}
caption{text-align:start;font-weight:bold;margin-bottom:8px}
`,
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
  const busy = computed(() => pending.value > 0)
  const error = shallowRef<Error>()
  const configuration = shallowRef<ExportOptions>({})
  let source = new AbortController()
  let queue = Promise.resolve()
  const formats = computed(() => toValue(options.configuration).formats ?? ['xlsx', 'pdf'] as const)
  const available = computed(() => toValue(options.available) && (formats.value.length > 0 || Boolean(toValue(options.hasDownloads))))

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
    if (!target.value) throw new Error('[loom] Export template is not ready.')
    return target.value
  }

  function reportError(cause: unknown) {
    error.value = cause instanceof Error ? cause : new Error(String(cause))
  }

  function run(operation: (signal: AbortSignal) => Promise<void> | void): Promise<void> {
    if (!available.value) return Promise.resolve()
    const { signal } = source
    pending.value += 1
    queue = queue.then(async () => {
      try {
        if (signal.aborted || !available.value) return
        error.value = undefined
        await operation(signal)
      } catch (cause) {
        if (!signal.aborted) reportError(cause)
      } finally {
        if (!signal.aborted) pending.value--
      }
    })
    return queue
  }

  function output(format: ExportFormat) {
    if (!formats.value.includes(format)) return Promise.resolve()
    return run(async (signal) => {
      const { document } = await prepare(signal)
      const { downloadXlsx, print } = await import('@southneuhof/spool')
      signal.throwIfAborted()
      const { orientation, filename, styles, component } = configuration.value
      if (format === 'pdf') await print({ target: await prepareTarget(signal), orientation, title: filename, styles, signal })
      else await downloadXlsx(component ? await prepareTarget(signal) : document, { orientation, filename, styles, signal })
    })
  }

  const controls = computed<ExportControls>(() => ({
    available: available.value,
    disabled: busy.value || !available.value,
    pending: busy.value,
    error: error.value,
    formats: formats.value,
    openPreview: () => run(async (signal) => {
      await prepare(signal, true)
      await prepareTarget(signal)
      open.value = true
    }),
    printPdf: () => output('pdf'),
    downloadXlsx: () => output('xlsx'),
    runDownload: run,
  }))

  watch([() => toValue(options.source), available], () => {
    source.abort()
    source = new AbortController()
    queue = Promise.resolve()
    pending.value = 0
    snapshot.value = undefined
    renderDocument.value = false
    error.value = undefined
    if (!available.value) open.value = false
    else if (open.value) void controls.value.openPreview()
  }, { deep: true })

  onBeforeUnmount(() => source.abort())
  return { controls, open, target, snapshot: computed(() => renderDocument.value ? snapshot.value : undefined), configuration, reportError }
}
