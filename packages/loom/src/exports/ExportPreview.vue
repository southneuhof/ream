<script setup lang="ts" generic="TRecord extends object, TContext extends object">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import type { PreparedPrint } from '@southneuhof/spool'
import type { ExportControls, ExportOptions, ExportFormat } from './contracts'
import type { ViewExportSnapshot } from './document'
import { ExportFields, ExportTable } from '@southneuhof/spool/vue'
import TabStrip from '../components/composites/TabStrip.vue'
import DisplayValue from '../display/DisplayValue.vue'
import { useFrameworkUiDefaults } from '../defaults/uiDefaults'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@southneuhof/loom-m3-vue'

const props = defineProps<{ snapshot?: ViewExportSnapshot<TRecord, TContext>; configuration: ExportOptions; controls: ExportControls; outputFormats?: readonly ExportFormat[] }>()
const entries = computed(() => props.snapshot?.entries.map(row => Object.fromEntries(row.map(entry => [entry.field.key, entry]))))
const formats = computed(() => (props.outputFormats ?? props.controls.formats).filter(format => props.controls.formats.includes(format)))
const emit = defineEmits<{ error: [error: Error] }>()
const open = defineModel<boolean>({ default: false })
const target = defineModel<HTMLElement>('target')
const host = ref<HTMLElement>()
const previewHost = ref<HTMLElement>()
const sheets = shallowRef<readonly { name: string; element: HTMLElement }[]>([])
const selected = ref(0)
const panelId = useId()
const tabButtons = ref<HTMLButtonElement[]>([])
const ui = useFrameworkUiDefaults()
const preparing = ref(false)
watch(host, value => { target.value = value }, { flush: 'sync' })
watch([host, previewHost, open, () => props.configuration, () => props.snapshot], async ([element, container, visible, configuration], _, onCleanup) => {
  sheets.value = []
  preparing.value = false
  if (!visible || !element || !container) return
  const controller = new AbortController()
  const { signal } = controller
  let prepared: PreparedPrint | undefined
  onCleanup(() => {
    controller.abort()
    prepared?.dispose()
  })
  preparing.value = true
  try {
    const { discoverSheets, prepareDocument } = await import('@southneuhof/spool')
    signal.throwIfAborted()
    const { orientation, styles } = configuration
    prepared = await prepareDocument({ target: element, container, orientation, styles, title: ui.exportPreviewLabel, signal })
    if (signal.aborted) return prepared.dispose()
    prepared.frame.style.cssText = 'width:100%;height:60vh;border:0;position:static;visibility:visible'
    prepared.frame.removeAttribute('aria-hidden')
    sheets.value = discoverSheets(prepared.target)
    showSheet(0)
  } catch (cause) {
    if (!signal.aborted) emit('error', cause instanceof Error ? cause : new Error(String(cause)))
  } finally {
    if (!signal.aborted) preparing.value = false
  }
}, { flush: 'post' })

function showSheet(index: number) {
  selected.value = index
  sheets.value.forEach((sheet, i) => { sheet.element.hidden = i !== index })
}
function navigateSheets(event: KeyboardEvent) {
  let next: number
  if (event.key === 'ArrowRight') next = (selected.value + 1) % sheets.value.length
  else if (event.key === 'ArrowLeft') next = (selected.value - 1 + sheets.value.length) % sheets.value.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = sheets.value.length - 1
  else return
  event.preventDefault()
  showSheet(next)
  tabButtons.value[next]?.focus()
}
</script>
<template>
  <div style="position:fixed;left:-100000px;top:0;width:1000px;pointer-events:none" aria-hidden="true">
    <div v-if="snapshot" ref="host" class="loom-export-document">
      <component :is="configuration.component" v-if="configuration.component" v-bind="snapshot" :config="snapshot.config" />
      <ExportTable v-else-if="snapshot.document.kind === 'table'" :document="snapshot.document" :xlsx-metadata="false">
        <template #cell="{ column, index }">
          <DisplayValue v-if="entries?.[index]?.[column.id]" :field="entries[index][column.id].field" :record="entries[index][column.id].record" :value="entries[index][column.id].value" :index="index" />
        </template>
      </ExportTable>
      <ExportFields v-else :document="snapshot.document" :xlsx-metadata="false">
        <template #value="{ index }">
          <DisplayValue v-if="snapshot.entries[0]?.[index]" :field="snapshot.entries[0][index].field" :record="snapshot.entries[0][index].record" :value="snapshot.entries[0][index].value" :index="index" />
        </template>
      </ExportFields>
    </div>
  </div>
  <Dialog v-model:open="open">
    <DialogContent show-close class="w-full min-w-0 max-w-6xl max-h-[95vh]">
      <DialogHeader>
        <DialogTitle>{{ ui.exportPreviewLabel }}</DialogTitle>
        <DialogDescription>{{ snapshot?.document.title ?? ui.exportDocumentLabel }}</DialogDescription>
      </DialogHeader>
      <TabStrip v-show="sheets.length > 1" :active="selected" compact>
        <div role="tablist" :aria-label="ui.exportWorksheetsLabel">
          <button v-for="(sheet, index) in sheets" :id="`${panelId}-tab-${index}`" ref="tabButtons" :key="index" type="button" role="tab" :tabindex="selected === index ? 0 : -1" :aria-controls="panelId" :aria-selected="selected === index" class="m3-state-layer" @keydown="navigateSheets" @click="showSheet(index)"><span :data-tab-label="sheet.name">{{ sheet.name }}</span></button>
        </div>
      </TabStrip>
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
