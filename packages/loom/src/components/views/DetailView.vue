<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>, TId extends RecordIdentity = RecordIdentity">
import { computed, useSlots } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button, Card, IconButton } from '@southneuhof/loom-m3-vue'
import type { RecordIdentity, SubmitError } from '../../contracts'
import type { ExportControls } from '../../exports/contracts'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { useDisplayFormatters } from '../../display/formatters'
import { resolveDisplayFields } from '../../display/resolveDisplay'
import { createExportSnapshot, mergeReportConfiguration } from '../../exports/document'
import ExportPreview from '../../exports/ExportPreview.vue'
import { useExport } from '../../exports/useExport'
import { stableToken } from '../../query/client'
import { resourceFields, sameIdentity, sourceScope } from '../../resources/define'
import { routeTarget, useResource } from '../../resources/useResource'
import { useFrameworkAdapters } from '../../runtime'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import type { DetailProps } from '../core/contracts'
import DetailFields from '../core/DetailFields.vue'
import { useRecord } from '../core/useRecord'
import type { DetailViewActions, DetailViewControls, DetailViewProps, DetailViewReadyProps, ListViewDeleteState, RouteTarget } from './contracts'
import DeleteConfirmation from './DeleteConfirmation.vue'
import PageHeader from './PageHeader.vue'
import { withCurrentQuery } from './routeQuery'
import { useDeleteAction } from './useDeleteAction'

const props = withDefaults(defineProps<DetailViewProps<TRecord, TContext, TId>>(), { backTo: undefined, afterDeleteTo: undefined, updateRoute: undefined, export: undefined })
type CanFn = DetailViewActions<TRecord>['can']
defineSlots<{
  [name: `value:${string}`]: (props: { value: unknown; record: TRecord; field: unknown }) => unknown
  header?: (props: DetailViewControls<TRecord>) => unknown
  title?: (props: DetailViewControls<TRecord>) => unknown
  description?: (props: DetailViewControls<TRecord>) => unknown
  'export-action'?: (props: { exportControls: ExportControls }) => unknown
  'edit-action'?: (props: { record: TRecord; can?: CanFn; target: RouteTarget }) => unknown
  'delete-action'?: (props: { record: TRecord; can?: CanFn; deleteRecord: (record: TRecord) => Promise<unknown>; deleteState: ListViewDeleteState }) => unknown
  'header-actions'?: (props: DetailViewControls<TRecord>) => unknown
  loading?: () => unknown
  error?: (props: { error: SubmitError; refresh: () => Promise<void> }) => unknown
  empty?: () => unknown
  'refresh-error'?: (props: { error: SubmitError; refresh: () => Promise<void> }) => unknown
  body?: (props: DetailViewReadyProps<TRecord, TContext>) => unknown
}>()
const router = useRouter()
const slots = useSlots()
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
  const { fields, labels, load, scope, ...presentation } = config
  const selected = resourceFields(resource.fields, fields, f => f.display, labels)
  return {
    ...presentation, fields: selected.entries, labels: selected.labels, context: props.context ?? config.context,
    id, resource: resource.key, recordIdentity: resource.identity,
    source: {
      key: resource.key, operation: 'detail', scope: { ...scope, ...props.scope },
      load: async ctx => { resourceApi.requireAccess('detail'); const rec = await load({ ...ctx, id }); if (rec) resourceApi.checkRecord('detail', id, rec); return rec },
    },
  }
})
const can = computed(() => props.can ?? (props.resource ? resourceApi.can : undefined))
const deleteRecord = computed(() => props.deleteRecord ?? (props.resource?.delete ? resourceApi.deleteRecord : undefined))
const exportConfig = computed(() => props.export ?? props.resource?.exports?.detail)
const { record, error, loading, refresh } = useRecord<TRecord, TContext>(() => detail.value)
const backTo = computed(() => (props.backTo ?? operation.value?.backTo ?? routeTarget(props.resource?.list?.route)) || undefined)
const deleteIdentity = computed(() => stableToken([detail.value.resource, detail.value.source?.scope, detail.value.id ?? (record.value && (props.recordIdentity ?? detail.value.recordIdentity)?.(record.value))]))
const deleteAction = useDeleteAction<TRecord>({
  scope: [() => detail.value.resource, () => deleteIdentity.value, () => (detail.value.id === undefined ? detail.value.data ?? detail.value.load : undefined)],
  key: () => deleteIdentity.value, action: () => deleteRecord.value,
})
const updateTarget = computed(() => {
  const current = record.value
  const route = props.updateRoute ?? operation.value?.updateRoute
  if (!current || route === false || can.value?.('update', current) === false) return
  const target = route ? route(current) : routeTarget(props.resource?.update?.route, props.resource?.identity(current))
  return target === undefined ? undefined : withCurrentQuery(target, router)
})
const canDelete = computed(() => Boolean(record.value && deleteRecord.value && can.value?.('delete', record.value) !== false))
const deleteState = computed(() => deleteAction.state(deleteIdentity.value))
const deleteTitle = computed(() => {
  const value = props.resource?.delete?.confirmTitle
  return record.value && typeof value === 'function' ? value(record.value) : typeof value === 'string' ? value : undefined
})
const deleteMessage = computed(() => {
  const value = props.resource?.delete?.confirmMessage
  return record.value && typeof value === 'function' ? value(record.value) : typeof value === 'string' ? value : undefined
})

async function removeRecord() {
  const revision = deleteAction.revision.value
  if (!record.value || !(await deleteAction.confirm(record.value, deleteIdentity.value)) || revision !== deleteAction.revision.value) return
  const destination = props.afterDeleteTo ?? operation.value?.afterDeleteTo ?? backTo.value
  try {
    if (destination === 'history') router.back()
    else if (destination) await router.replace(withCurrentQuery(destination, router))
  } catch (cause) { toast.error(cause instanceof Error ? cause.message : String(cause)) }
}

const exportConfiguration = computed(() => {
  const config = typeof exportConfig.value === 'object' ? exportConfig.value : {}
  return { ...config, orientation: config.orientation ?? ('portrait' as const), formats: config.formats ?? (['pdf'] as const) }
})
const canExport = (current?: TRecord) => (props.exportAccess?.(current) ?? true) && (!props.resource || resourceApi.can('detail', current))
  && (exportConfiguration.value.permission === undefined || access.allows({ operation: 'detail', permission: exportConfiguration.value.permission, record: current }))
const exportState = useExport({
  available: () => Boolean(exportConfig.value && record.value && canExport(record.value) && !loading.value && !error.value),
  source: () => [detail.value, exportConfig.value, record.value], configuration: exportConfiguration,
  async prepare(signal) {
    signal.throwIfAborted()
    if (props.resource) resourceApi.requireAccess('detail', record.value)
    let current = record.value
    if (!current) throw new Error('[loom] Export record is not ready.')
    const source = detail.value
    const { detail: override, title = props.title } = exportConfiguration.value
    const configuration = mergeReportConfiguration(source, override)
    if (override?.load && override.load !== source.load) {
      current = await override.load({ id: source.id, searchParameters: sourceScope(source.source, source.searchParameters, override.searchParameters), signal })
      if (!current) throw new Error('[loom] Export record was not found.')
    } else if (override?.data !== undefined) current = override.data
    if (source.recordIdentity && source.id !== undefined && !sameIdentity(source.recordIdentity(current), source.id)) throw new Error('[loom] Export loader returned a different record identity.')
    if (!canExport(current)) throw new Error('[loom] Export record access is not allowed.')
    signal.throwIfAborted()
    const context = configuration.context ?? ({} as TContext)
    return createExportSnapshot({ kind: 'fields', title, rows: [current], context, config: configuration, fields: resolveDisplayFields({ entries: configuration.fields, labels: configuration.labels, context, record: current, surface: 'detail', formatters }) })
  },
})
const exportControls = exportState.controls
const controls = computed<DetailViewControls<TRecord>>(() => ({
  record: record.value, loading: loading.value, error: error.value, refresh, exportControls: exportControls.value,
  updateTarget: updateTarget.value, can: can.value, deleteRecord: deleteRecord.value ? deleteAction.run : undefined, deleteState: deleteState.value,
}))
const readyProps = computed<DetailViewReadyProps<TRecord, TContext> | undefined>(() => {
  if (!record.value) return undefined
  const { load: _l, source: _s, ...configuration } = detail.value
  return { record: record.value, exportControls: exportControls.value, detail: { ...configuration, data: record.value } }
})
</script>

<template>
  <section class="is-detail-view flex flex-col gap-2">
    <PageHeader :title="title ?? operation?.title ?? ''" :description="description ?? operation?.description" :back-to="backTo">
      <template v-if="$slots.header" #header><slot name="header" v-bind="controls" /></template>
      <template v-if="$slots.title" #title><slot name="title" v-bind="controls" /></template>
      <template v-if="$slots.description" #description><slot name="description" v-bind="controls" /></template>
      <template v-if="$slots['header-actions'] || updateTarget || canDelete || exportControls.available" #header-actions>
        <slot v-if="exportControls.available" name="export-action" :export-controls="exportControls">
          <IconButton type="button" variant="standard" :ariaLabel="uiDefaults.exportLabel" :disabled="exportControls.disabled" @click="exportControls.formats.includes('xlsx') ? exportControls.openPreview() : exportControls.printPdf()"><Icon name="download" size="base" /></IconButton>
        </slot>
        <slot v-if="record && updateTarget" name="edit-action" :record="record" :can="can" :target="updateTarget">
          <RouterLink v-slot="{ href, navigate }" custom :to="updateTarget">
            <Button type="button" variant="outlined" as="a" v-bind="{ href }" @click="navigate"><template #leading><Icon name="edit" size="base" /></template>{{ props.actionLabels?.edit ?? 'Edit' }}</Button>
          </RouterLink>
        </slot>
        <slot v-if="record && canDelete" name="delete-action" :record="record" :can="can" :delete-record="deleteAction.run" :delete-state="deleteState">
          <DeleteConfirmation :state="deleteState" :title="deleteTitle" :message="deleteMessage" :open="deleteAction.openKey.value === deleteIdentity" :confirm="removeRecord" @update:open="deleteAction.setOpen(deleteIdentity, $event)">
            <Button type="button" variant="outlined" tone="error" :disabled="deleteState.disabled"><template #leading><Icon name="delete-bin" size="base" /></template>{{ props.actionLabels?.delete ?? 'Delete' }}</Button>
          </DeleteConfirmation>
        </slot>
        <slot name="header-actions" v-bind="controls" />
        <p v-if="exportControls.error" role="alert">{{ exportControls.error.message }}</p>
      </template>
    </PageHeader>
    <DeleteConfirmation v-if="deleteState.error" :state="deleteState" :confirm="removeRecord" show-error />
    <slot v-if="!record && loading" name="loading"><LoadingState /></slot>
    <slot v-else-if="!record && error" name="error" :error="error" :refresh="refresh"><p role="alert">{{ error.message }}</p></slot>
    <slot v-else-if="!readyProps" name="empty"><p>{{ uiDefaults.notFoundLabel }}</p></slot>
    <template v-else>
      <slot v-if="error" name="refresh-error" :error="error" :refresh="refresh"><p role="alert">{{ error.message }}</p></slot>
      <slot v-if="$slots.body" name="body" v-bind="readyProps" />
      <Card v-else variant="outlined" class="bg-surface-container gap-4 p-0">
        <div class="overflow-x-auto p-3 sm:p-4">
          <DetailFields :record="readyProps.record" :schema="detail.schema" :fields="detail.fields" :labels="detail.labels" :sections="detail.sections" :context="detail.context">
            <template v-for="name in Object.keys(slots).filter(n => n.startsWith('value:'))" :key="name" #[name]="slotProps"><slot :name="name" v-bind="slotProps ?? {}" /></template>
          </DetailFields>
        </div>
      </Card>
    </template>
  </section>
  <ExportPreview :state="exportState" />
</template>
