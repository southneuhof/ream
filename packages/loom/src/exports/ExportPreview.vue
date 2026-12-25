<script setup lang="ts" generic="TRecord extends object, TContext extends object">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import type { PreparedPrint } from '@southneuhof/spool'
import { ExportFields, ExportTable } from '@southneuhof/spool/vue'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@southneuhof/loom-m3-vue'
import TabStrip from '../components/composites/TabStrip.vue'
import { useFrameworkUiDefaults } from '../defaults/uiDefaults'
import DisplayValue from '../display/DisplayValue.vue'
import type { ExportFormat } from './contracts'
import type { ViewExportSnapshot } from './document'
import type { ExportState } from './useExport'

const props = defineProps<{ state: ExportState<ViewExportSnapshot<TRecord, TContext>>; outputFormats?: readonly ExportFormat[] }>()
const { state } = props
const previewHost = ref<HTMLElement>()
const sheets = shallowRef<readonly { name: string; element: HTMLElement }[]>([])
const selected = ref(0)
const preparing = ref(false)
const panelId = useId()
const ui = useFrameworkUiDefaults()
const snapshot = state.snapshot
const controls = state.controls
const formats = computed(() => (props.outputFormats ?? controls.value.formats).filter(f => controls.value.formats.includes(f)))
const showSheet = (index: number) => {
  selected.value = index
  sheets.value.forEach((s, i) => { s.element.hidden = i !== index })
}
const displayProps = (entry: ViewExportSnapshot<TRecord, TContext>['entries'][number][number] | undefined, index: number) =>
  entry && { field: entry.field, record: entry.record, value: entry.value, index }
const cellEntry = (row: number, key: string) => displayProps(snapshot.value?.entries[row]?.find(e => e.field.key === key), row)

watch([state.target, previewHost, state.open, state.configuration, snapshot], async ([element, container, visible, { orientation, styles }], _, onCleanup) => {
  sheets.value = []
  preparing.value = false
  if (!visible || !element || !container) return
  const controller = new AbortController()
  const { signal } = controller
  let prepared: PreparedPrint | undefined
  onCleanup(() => { controller.abort(); prepared?.dispose() })
  preparing.value = true
  try {
    const { discoverSheets, prepareDocument } = await import('@southneuhof/spool')
    signal.throwIfAborted()
    prepared = await prepareDocument({ target: element, container, orientation, styles, title: ui.exportPreviewLabel, signal })
    if (signal.aborted) return prepared.dispose()
    prepared.frame.style.cssText = 'width:100%;height:60vh;border:0;position:static;visibility:visible'
    prepared.frame.removeAttribute('aria-hidden')
    sheets.value = discoverSheets(prepared.target)
    showSheet(0)
  } catch (cause) {
    if (!signal.aborted) state.reportError(cause)
  } finally {
    if (!signal.aborted) preparing.value = false
  }
}, { flush: 'post' })
</script>
<template>
  <div style="position:fixed;left:-100000px;top:0;width:1000px;pointer-events:none" aria-hidden="true">
    <div v-if="snapshot" :ref="el => { state.target.value = (el as HTMLElement | null) ?? undefined }" class="loom-export-document">
      <component :is="state.configuration.value.component" v-if="state.configuration.value.component" v-bind="snapshot" :config="snapshot.config" />
      <ExportTable v-else-if="snapshot.document.kind === 'table'" :document="snapshot.document" :xlsx-metadata="false">
        <template #cell="{ column, index }"><DisplayValue v-if="cellEntry(index, column.id)" v-bind="cellEntry(index, column.id)!" /></template>
      </ExportTable>
      <ExportFields v-else :document="snapshot.document" :xlsx-metadata="false">
        <template #value="{ index }"><DisplayValue v-if="snapshot.entries[0]?.[index]" v-bind="displayProps(snapshot.entries[0][index], index)!" /></template>
      </ExportFields>
    </div>
  </div>
  <Dialog v-model:open="state.open.value">
    <DialogContent show-close class="w-full min-w-0 max-w-6xl max-h-[95vh]">
      <DialogHeader><DialogTitle>{{ ui.exportPreviewLabel }}</DialogTitle><DialogDescription>{{ snapshot?.document.title ?? ui.exportDocumentLabel }}</DialogDescription></DialogHeader>
      <TabStrip v-show="sheets.length > 1" :items="sheets.map((s, i) => ({ key: String(i), label: s.name, id: `${panelId}-tab-${i}`, controls: panelId }))" :active="selected" :select="showSheet" :label="ui.exportWorksheetsLabel" compact />
      <div :id="panelId" ref="previewHost" role="tabpanel" :aria-labelledby="sheets.length > 1 ? `${panelId}-tab-${selected}` : undefined" />
      <p v-if="preparing" role="status">{{ ui.loadingLabel }}</p>
      <p v-if="controls.error" role="alert">{{ controls.error.message }}</p>
      <DialogFooter>
        <Button v-if="formats.includes('pdf')" variant="outlined" :disabled="controls.disabled || preparing" @click="controls.printPdf">{{ ui.exportPdfLabel }}</Button>
        <Button v-if="formats.includes('xlsx')" :disabled="controls.disabled || preparing" @click="controls.downloadXlsx">{{ ui.exportXlsxLabel }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
