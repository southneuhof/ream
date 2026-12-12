<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>, TId extends RecordIdentity = RecordIdentity">
import { computed, useSlots } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import type { DetailViewControls, DetailViewProps, DetailViewReadyProps } from './contracts'
import type { RecordIdentity } from '../../contracts/load'
import type { DetailProps } from '../core/contracts'
import { resourceFields } from '../../resources/fields'
import { sourceScope } from '../../resources/source'
import { routeTarget, useResource } from '../../resources/useResource'
import { useDisplayFormatters } from '../../display/formatters'
import { useFrameworkAdapters } from '../../adapters/projectAdapters'
import { useRecord } from '../core/useRecord'
import DetailFields from '../core/DetailFields.vue'
import { Button, Card, IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import ExportPreview from '../../exports/ExportPreview.vue'
import { useExport } from '../../exports/useExport'
import { createExportSnapshot, mergeReportConfiguration } from '../../exports/document'
import { resolveDisplayFields } from '../../display/resolveDisplay'
import { composeSourceGuards } from '../../resources/sourceGuard'
import DeleteConfirmation from './DeleteConfirmation.vue'
import { stableValue } from '../../query/keys'
import PageHeader from './PageHeader.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { withCurrentQuery } from './routeQuery'
import { useDeleteAction } from './useDeleteAction'

const props = withDefaults(defineProps<DetailViewProps<TRecord, TContext, TId>>(),
  { backTo: undefined, afterDeleteTo: undefined, updateRoute: undefined, export: undefined })
const router = useRouter()
const uiDefaults = useFrameworkUiDefaults()
const formatters = useDisplayFormatters()
const { access } = useFrameworkAdapters()
const resourceApi = useResource(() => props.resource)
const operation = computed(() => props.resource?.detail)
const detail = computed<DetailProps<TRecord, TContext>>(() => {
  if (props.detail) return props.detail
  const { resource, id } = props
  const config = operation.value
  if (!resource || !config || id === undefined) throw new Error('[loom] DetailView requires a detail or a resource id.')
  const { fields, labels, load, scope, sourceGuard, ...presentation } = config
  const selected = resourceFields(resource.fields, fields, field => field.display, labels)
  return {
    ...presentation, fields: selected.entries, labels: selected.labels, context: props.context ?? config.context,
    id, resource: resource.key, recordIdentity: resource.identity,
    source: { key: resource.key, operation: 'detail', scope: { ...scope, ...props.scope }, load: context => load({ ...context, id }) },
    sourceGuard: {
      beforeLoad(request) { resourceApi.requireAccess('detail'); sourceGuard?.beforeLoad(request) },
      record(record) { resourceApi.checkRecord('detail', id, record); sourceGuard?.record(record) },
    },
  }
})
const can = computed(() => props.can ?? (props.resource ? resourceApi.can : undefined))
const deleteRecord = computed(() => props.deleteRecord ?? (props.resource?.delete ? resourceApi.deleteRecord : undefined))
const exportConfig = computed(() => props.export ?? props.resource?.exports?.detail)
const { record, error, loading, refresh } = useRecord<TRecord, TContext>(() => detail.value)
const backTo = computed(() => {
  const target = props.backTo ?? operation.value?.backTo ?? routeTarget(props.resource?.list?.route)
  return target || undefined
})

const deleteIdentity = computed(() => {
  const identify = props.recordIdentity ?? detail.value.recordIdentity
  return JSON.stringify(stableValue([detail.value.resource, detail.value.source?.scope, detail.value.id ?? (record.value && identify?.(record.value))]))
})
const deleteAction = useDeleteAction<TRecord>({
  scope: [
    () => detail.value.resource,
    () => deleteIdentity.value,
    () => detail.value.id === undefined ? detail.value.data ?? detail.value.load : undefined,
  ],
  key: () => deleteIdentity.value,
  action: () => deleteRecord.value,
})

const updateTarget = computed(() => {
  const current = record.value
  const route = props.updateRoute ?? operation.value?.updateRoute
  if (!current || route === false || can.value?.('update', current) === false) return
  const resource = props.resource
  const target = route ? route(current) : routeTarget(resource?.update?.route, resource?.identity(current))
  return target === undefined ? undefined : withCurrentQuery(target, router)
})
const canDelete = computed(() => Boolean(record.value && deleteRecord.value && can.value?.('delete', record.value) !== false))
const deleteState = computed(() => deleteAction.state(deleteIdentity.value))

async function removeRecord() {
  const revision = deleteAction.revision.value
  const identity = deleteIdentity.value
  if (!record.value || !await deleteAction.confirm(record.value, identity) || revision !== deleteAction.revision.value) return
  const destination = props.afterDeleteTo ?? operation.value?.afterDeleteTo ?? backTo.value
  try {
    if (destination === 'history') router.back()
    else if (destination) await router.replace(withCurrentQuery(destination, router))
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  }
}

const exportConfiguration = computed(() => {
  const configuration = typeof exportConfig.value === 'object' ? exportConfig.value : {}
  return { ...configuration, orientation: configuration.orientation ?? 'portrait' as const, formats: configuration.formats ?? ['pdf'] as const }
})
function canExport(current?: TRecord) {
  const permission = exportConfiguration.value.permission
  return (props.exportAccess?.(current) ?? true) && (!props.resource || resourceApi.can('detail', current))
    && (permission === undefined || access.allows({ operation: 'detail', permission, record: current }))
}
const exportState = useExport({
  available: () => Boolean(exportConfig.value) && Boolean(record.value) && canExport(record.value) && !loading.value && !error.value,
  source: () => [detail.value, exportConfig.value, record.value],
  configuration: exportConfiguration,
  async prepare(signal) {
    signal.throwIfAborted()
    let current = record.value
    if (!current) throw new Error('[loom] Export record is not ready.')
    const source = detail.value
    const { detail: override, title = props.title } = exportConfiguration.value
    const configuration = mergeReportConfiguration(source, override)
    const sourceGuard = source.sourceGuard
    const overrideGuard = override?.sourceGuard
    const guard = sourceGuard && overrideGuard ? composeSourceGuards(sourceGuard, overrideGuard) : sourceGuard ?? overrideGuard
    const loadContext = { id: source.id, searchParameters: sourceScope(undefined, { ...override?.searchParameters, ...source.source?.scope, ...source.searchParameters }), signal }
    const alternateLoad = override?.load
    guard?.beforeLoad(loadContext)
    if (alternateLoad && alternateLoad !== source.load) {
      if (!sourceGuard) throw new Error('[loom] An alternate export loader requires the effective sourceGuard.')
      current = await alternateLoad(loadContext)
      if (!current) throw new Error('[loom] Export record was not found.')
    }
    const alternateData = override?.data
    if (alternateData !== undefined && alternateData !== record.value) {
      if (!sourceGuard) throw new Error('[loom] Alternate export data requires the effective sourceGuard.')
      current = alternateData
    }
    guard?.record(current)
    if (source.recordIdentity && source.id !== undefined && JSON.stringify(stableValue(source.recordIdentity(current))) !== JSON.stringify(stableValue(source.id))) throw new Error('[loom] Export loader returned a different record identity.')
    if (!canExport(current)) throw new Error('[loom] Export record access is not allowed.')
    signal.throwIfAborted()
    const context = configuration.context ?? ({} as TContext)
    return createExportSnapshot({ kind: 'fields', title, rows: [current], context, config: configuration, fields: resolveDisplayFields({ entries: configuration.fields, labels: configuration.labels, context, record: current, surface: 'detail', formatters }) })
  },
})
const exportControls = exportState.controls
const controls = computed<DetailViewControls<TRecord>>(() => ({
  record: record.value,
  loading: loading.value,
  error: error.value,
  refresh,
  exportControls: exportControls.value,
  updateTarget: updateTarget.value,
  can: can.value,
  deleteRecord: deleteRecord.value ? deleteAction.run : undefined,
  deleteState: deleteState.value,
}))
const readyProps = computed<DetailViewReadyProps<TRecord, TContext> | undefined>(() => {
  const current = record.value
  if (!current) return undefined
  const { load, source, ...configuration } = detail.value
  return { record: current, exportControls: exportControls.value, detail: { ...configuration, data: current } }
})
const slots = useSlots()
const detailSlotNames = () => Object.keys(slots).filter(name => name.startsWith('value:'))
const hasHeaderControls = () => slots.controls || updateTarget.value || canDelete.value || exportControls.value.available
</script>

<template>
  <section class="is-detail-view flex flex-col gap-2">
    <slot name="header" v-bind="controls" :export-controls="exportControls">
      <PageHeader :title="title ?? operation?.title ?? ''" :description="description ?? operation?.description" :back-to="backTo">
        <template v-if="$slots.title" #title><slot name="title" v-bind="controls" /></template>
        <template v-if="$slots.description" #description><slot name="description" v-bind="controls" /></template>
        <template v-if="hasHeaderControls()" #controls>
          <slot v-if="exportControls.available" name="export-action" :export-controls="exportControls">
            <IconButton type="button" variant="standard" :ariaLabel="uiDefaults.exportLabel" :disabled="exportControls.disabled" @click="exportControls.formats.includes('xlsx') ? exportControls.openPreview() : exportControls.printPdf()">
              <Icon name="download" size="base" />
            </IconButton>
          </slot>
          <template v-if="record && updateTarget">
            <slot name="edit-action" :record="record" :can="can" :target="updateTarget">
              <RouterLink v-slot="{ href, navigate }" custom :to="updateTarget">
                <Button type="button" variant="outlined" as="a" v-bind="{ href }" @click="navigate">
                  <template #leading><Icon name="edit" size="base" /></template>
                  {{ props.actionLabels?.edit ?? 'Edit' }}
                </Button>
              </RouterLink>
            </slot>
          </template>
          <template v-if="record && canDelete">
            <slot name="delete-action" :record="record" :can="can" :delete-record="deleteAction.run" :delete-state="deleteState">
              <DeleteConfirmation :state="deleteState" :open="deleteAction.openKey.value === deleteIdentity"
                :confirm="removeRecord" @update:open="deleteAction.setOpen(deleteIdentity, $event)">
                <Button type="button" variant="outlined" tone="error" :disabled="deleteState.disabled">
                  <template #leading><Icon name="delete-bin" size="base" /></template>
                  {{ props.actionLabels?.delete ?? 'Delete' }}
                </Button>
              </DeleteConfirmation>
            </slot>
          </template>
          <slot name="controls" v-bind="controls" />
          <p v-if="exportControls.error" role="alert">{{ exportControls.error.message }}</p>
        </template>
      </PageHeader>
    </slot>

    <DeleteConfirmation v-if="deleteState.error" :state="deleteState" :confirm="removeRecord" show-error />

    <slot v-if="!record && loading" name="loading"><LoadingState /></slot>
    <slot v-else-if="!record && error" name="error" :error="error" :refresh="refresh">
      <p role="alert">{{ error.message }}</p>
    </slot>
    <slot v-else-if="!readyProps" name="empty"><p>{{ uiDefaults.notFoundLabel }}</p></slot>
    <template v-else>
      <slot v-if="error" name="read-error" :error="error" :refresh="refresh">
        <p role="alert">{{ error.message }}</p>
      </slot>
      <slot v-if="$slots.body" name="body" v-bind="readyProps" />
      <Card v-else variant="outlined" class="bg-surface-container gap-4 p-0">
        <div class="overflow-x-auto p-3 sm:p-4">
          <DetailFields :record="readyProps.record" :schema="detail.schema" :fields="detail.fields" :labels="detail.labels" :sections="detail.sections" :context="detail.context">
            <template v-for="name in detailSlotNames()" #[name]="slotProps" :key="name">
              <slot :name="name" v-bind="slotProps ?? {}" />
            </template>
          </DetailFields>
        </div>
      </Card>
    </template>
  </section>
  <ExportPreview v-model="exportState.open.value" v-model:target="exportState.target.value" :snapshot="exportState.snapshot.value" :configuration="exportState.configuration.value" :controls="exportControls" @error="exportState.reportError" />
</template>
