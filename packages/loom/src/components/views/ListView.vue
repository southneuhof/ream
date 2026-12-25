<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TFilterInput extends object = Partial<TQuery>, TContext extends object = Readonly<Record<string, unknown>>, TId extends RecordIdentity = RecordIdentity, TFilterOutput extends Partial<TQuery> = Partial<TQuery>">
import { computed, defineAsyncComponent, h, watch, type FunctionalComponent } from 'vue'
import { useRouter } from 'vue-router'
import { createReusableTemplate } from '@vueuse/core'
import { Button, Card, IconButton, Menu, MenuContent, MenuItem, MenuTrigger } from '@southneuhof/loom-m3-vue'
import type { RecordIdentity } from '../../contracts'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { useDisplayFormatters } from '../../display/formatters'
import { resolveDisplayFields } from '../../display/resolveDisplay'
import { collectExportRows } from '../../exports/collectRows'
import type { ExportControls } from '../../exports/contracts'
import { createExportSnapshot, mergeReportConfiguration } from '../../exports/document'
import { useExport } from '../../exports/useExport'
import { stableToken, type QueryValues } from '../../query/client'
import { resolveIdentity, resourceFields, sourceScope } from '../../resources/define'
import { routeTarget, useResource } from '../../resources/useResource'
import { useFrameworkAdapters } from '../../runtime'
import Icon from '../base/Icon.vue'
import type { CollectionSlotProps, RowReorderPayload, TableContentProps, TableProps } from '../core/contracts'
import TableContent from '../core/TableContent.vue'
import { collectionContent, collectionSlot, useCollection } from '../core/useCollection'
import { useTablePreferences } from '../core/useTablePreferences'
import SearchBox from '../inputs/SearchBox.vue'
import type { ListViewActions, ListViewDeleteState, ListViewProps, ListViewSlotActions, RouteTarget } from './contracts'
import DeleteConfirmation from './DeleteConfirmation.vue'
import ListColumnsDialog from './ListColumnsDialog.vue'
import PageHeader from './PageHeader.vue'
import { withCurrentQuery } from './routeQuery'
import { useDeleteAction } from './useDeleteAction'
import { useListFilters, type FilterSlotProps } from './useListFilters'

const ExportPreview = defineAsyncComponent({ loader: () => import('../../exports/ExportPreview.vue'), suspensible: false })
const ListFilterPopover = defineAsyncComponent({ loader: () => import('./ListFilterPopover.vue'), suspensible: false })

const props = withDefaults(defineProps<ListViewProps<TRecord, TQuery, TFilterInput, TContext, TId, TFilterOutput>>(), { columnControls: undefined, createRoute: undefined, detailRoute: undefined, updateRoute: undefined, export: undefined })
const emit = defineEmits<{ (event: 'update:query', query: QueryValues): void; (event: 'export-error', error: unknown): void; (event: 'update:expandedKeys', keys: readonly string[]): void; (event: 'row-reorder', payload: RowReorderPayload<TRecord>): void }>()
type FilterProps = FilterSlotProps<TFilterInput, TFilterOutput>
type CanFn = ListViewActions<TRecord>['can']
const slots = defineSlots<{
  [name: `cell:${string}`]: (props: { value: unknown; record: TRecord; field: unknown; index: number }) => unknown
  collection?: (props: CollectionSlotProps<TRecord, TQuery> & { actions?: ListViewSlotActions<TRecord>; rowActions: typeof RowActions; exportControls: ExportControls }) => unknown
  'row-view-action'?: (props: { record: TRecord; can?: CanFn; target: RouteTarget }) => unknown
  'row-edit-action'?: (props: { record: TRecord; can?: CanFn; target: RouteTarget }) => unknown
  'row-delete-action'?: (props: { record: TRecord; can?: CanFn; deleteRecord?: ListViewSlotActions<TRecord>['deleteRecord']; deleteState: ListViewDeleteState }) => unknown
  'header-actions'?: (props: { exportControls: ExportControls }) => unknown
  'export-action'?: (props: { exportControls: ExportControls }) => unknown
  'column-dialog'?: (props: { columns: typeof columnFields.value; reset: () => void }) => unknown
  header?: (props: { exportControls: ExportControls }) => unknown
  title?: (props: { exportControls: ExportControls }) => unknown
  description?: (props: { exportControls: ExportControls }) => unknown
  empty?: () => unknown; footer?: (props: { exportControls: ExportControls }) => unknown
  'inline-filters'?: (props: FilterProps) => unknown; 'row-actions'?: (props: { record: TRecord }) => unknown
  'above-body'?: (props: FilterProps & Pick<CollectionSlotProps<TRecord, TQuery>, 'context' | 'loading' | 'error'> & { query: QueryValues }) => unknown
  toolbar?: (props: { exportControls: ExportControls } & FilterProps) => unknown
  body?: (props: CollectionSlotProps<TRecord, TQuery> & { setQuery: (patch: QueryValues) => void; replaceQuery: (values: QueryValues) => void; table: TableContentProps<TRecord, TQuery, TContext>; exportControls: ExportControls }) => unknown
}>()

const router = useRouter()
const { access } = useFrameworkAdapters()
const formatters = useDisplayFormatters()
const resourceApi = useResource(() => props.resource)
const uiDefaults = useFrameworkUiDefaults()
const list = computed(() => props.resource?.list)
const table = computed<TableProps<TRecord, TQuery, TContext>>(() => {
  if (props.table) return { ...props.table, namespace: props.table.namespace ?? 'table', pagination: props.table.pagination ?? 'always' }
  const { resource } = props
  const operation = list.value
  if (!resource || !operation) throw new Error('[loom] ListView requires a table or a list resource.')
  const { load, scope, columns, labels, querySchema, ...presentation } = operation
  const fields = resourceFields(resource.fields, columns, f => f.display, labels)
  return {
    ...presentation, columns: fields.entries, labels: fields.labels, context: props.context ?? operation.context,
    namespace: props.namespace ?? operation.namespace ?? resource.key, pagination: operation.pagination ?? 'always',
    query: props.query ?? operation.query, resource: resource.key,
    source: { key: resource.key, operation: 'list', scope: { ...scope, ...props.scope }, querySchema, load: req => { resourceApi.requireAccess('list'); return load(req) } },
  }
})
const collection = useCollection<TRecord, TQuery>(() => table.value, { onUpdateQuery: values => { filterState.cancelValidation(); emit('update:query', values) } })
const { records, meta, context, loading, error, updateQuery: setQuery, replaceQuery } = collection
const currentQuery = computed<QueryValues>(() => collection.query.value as QueryValues)
const treeSearch = computed(() => (props.tree?.expandOnSearch ? String(currentQuery.value.search ?? '') : ''))
const treeOptions = computed(() => (props.tree && treeSearch.value ? { ...props.tree, defaultExpandedKeys: 'all' as const } : props.tree))
const readReady = computed(() => !loading.value && !error.value)
const collectionScope = computed(() => collectionSlot(collection))
const content = computed(() => collectionContent(table.value, collectionScope.value))
const preserveQuery = (target?: RouteTarget) => (target === undefined ? undefined : withCurrentQuery(target, router))
const routes = computed(() => {
  const resource = props.resource
  const rowRoute = (route: ListViewActions<TRecord>['detailRoute'], op: 'detail' | 'update') =>
    route === false || (!route && !resource?.[op]?.route) ? undefined : (record: TRecord) => preserveQuery(route ? route(record) : routeTarget(resource?.[op]?.route, resource?.identity(record)))
  return {
    createRoute: preserveQuery((props.createRoute ?? list.value?.createRoute ?? routeTarget(resource?.create?.route)) || undefined),
    detailRoute: rowRoute(props.detailRoute ?? list.value?.detailRoute, 'detail'),
    updateRoute: rowRoute(props.updateRoute ?? list.value?.updateRoute, 'update'),
  }
})
const can = computed(() => props.can ?? (props.resource ? resourceApi.can : undefined))
const deleteRecord = computed(() => props.deleteRecord ?? (props.resource?.delete ? resourceApi.deleteRecord : undefined))
const recordIdentity = computed(() => props.recordIdentity ?? props.resource?.identity)
const exportConfig = computed(() => props.export ?? props.resource?.exports?.list)
const hasRowActions = () => Boolean(slots['row-actions'] || routes.value.detailRoute || routes.value.updateRoute || deleteRecord.value)
const createTarget = computed(() => (routes.value.createRoute && can.value?.('create') !== false ? routes.value.createRoute : undefined))

const filterState = useListFilters<TQuery, TFilterInput, TContext, TFilterOutput>(() => props.filters, table, currentQuery, replaceQuery)
const { session: filterSession, slotProps: filterSlotProps, activeCount: popoverActiveCount, popoverKeys, inlineError: filterError } = filterState
const viewSlots = new Set(['header', 'title', 'description', 'inline-filters', 'body', 'collection', 'header-actions', 'export-action', 'column-dialog', 'row-view-action', 'row-edit-action', 'row-delete-action', 'footer', 'row-actions', 'above-body', 'toolbar'])
const showColumnControls = computed(() => props.columnControls ?? !slots.body)
const columnFields = computed(() => resolveDisplayFields({ entries: table.value.columns, labels: table.value.labels, context: table.value.context, surface: 'table', formatters }))
const columnKeys = computed(() => columnFields.value.map(f => f.key))
const columnPreferences = useTablePreferences(() => table.value.namespace, columnKeys, () => table.value.minColumnWidth ?? 96)
const setVisibleColumns = (next: string[]) => { if (hasRowActions() || !columnKeys.value.length || columnKeys.value.some(k => next.includes(k))) columnPreferences.setVisible(next) }

const deleteKey = (record: TRecord) => (recordIdentity.value && deleteRecord.value ? stableToken([table.value.resource, resolveIdentity(table.value.resource ?? 'ListView', recordIdentity.value, record, 'delete')]) : undefined)
const deleteAction = useDeleteAction({ scope: [() => table.value.resource, () => recordIdentity.value], key: deleteKey, action: () => deleteRecord.value, readReady: () => readReady.value })
const deleteCopy = (record: TRecord) => {
  const cfg = props.resource?.delete
  return {
    title: typeof cfg?.confirmTitle === 'function' ? cfg.confirmTitle(record) : cfg?.confirmTitle,
    message: typeof cfg?.confirmMessage === 'function' ? cfg.confirmMessage(record) : cfg?.confirmMessage,
  }
}
function rowActionBindings(record: TRecord) {
  const { detailRoute, updateRoute } = routes.value
  const allowed = can.value
  const canDelete = !!deleteRecord.value && allowed?.('delete', record) !== false
  const identity = canDelete ? deleteKey(record) : undefined
  const copy = canDelete ? deleteCopy(record) : undefined
  return {
    record, can: allowed, canDelete, identity, deleteState: deleteAction.state(identity),
    deleteTitle: copy?.title, deleteMessage: copy?.message,
    links: [
      { slot: 'row-view-action', icon: 'eye', label: props.actionLabels?.view ?? 'View', target: detailRoute && allowed?.('detail', record) !== false ? detailRoute(record) : undefined },
      { slot: 'row-edit-action', icon: 'edit', label: props.actionLabels?.edit ?? 'Edit', target: updateRoute && allowed?.('update', record) !== false ? updateRoute(record) : undefined },
    ] as const,
  }
}
const [DefineRowActions, ReuseRowActions] = createReusableTemplate<ReturnType<typeof rowActionBindings>>({ inheritAttrs: false })
const RowActions: FunctionalComponent<{ record: TRecord }> = ({ record }) => h(ReuseRowActions, rowActionBindings(record))

const activeExportQuery = ({ page: _p, pageSize: _l, ...query }: QueryValues = currentQuery.value) => query as TQuery
const exportConfiguration = computed(() => {
  const config = typeof exportConfig.value === 'object' ? exportConfig.value : {}
  const filename = typeof config.filename === 'function' ? config.filename({ query: activeExportQuery() }) : config.filename
  return { ...config, filename: filename ?? `${table.value.namespace ?? 'export'}-${Date.now()}`.replace(/[^a-zA-Z0-9._-]/g, '-'), orientation: config.orientation ?? ('landscape' as const) }
})
const downloadOptions = computed(() => exportConfiguration.value.downloads ?? [])
const exportState = useExport({
  available: () => exportConfig.value !== false && (props.exportAccess?.() ?? true) && (!props.resource || resourceApi.can('list'))
    && (exportConfiguration.value.permission === undefined || access.allows({ operation: 'list', permission: exportConfiguration.value.permission }))
    && Boolean(table.value.data || table.value.load || table.value.source || downloadOptions.value.length),
  hasDownloads: () => downloadOptions.value.length > 0,
  source: () => [table.value, currentQuery.value, exportConfig.value, columnPreferences.visibleKeys.value], configuration: exportConfiguration,
  async prepare(signal) {
    if (props.resource) resourceApi.requireAccess('list')
    const source = table.value
    const report = exportConfiguration.value
    const patch = report.table
    const configuration = mergeReportConfiguration(source, patch)
    const query = { ...currentQuery.value, ...patch?.query } as TQuery & QueryValues
    const searchParameters = sourceScope(source.source, source.searchParameters, patch?.searchParameters)
    let data = patch?.load ? undefined : patch?.data ?? source.data
    const firstPage = !report.load && !patch?.load && !patch?.query && !patch?.searchParameters && !patch?.querySchema && !source.reorderable && readReady.value && Number(currentQuery.value.page) === 1 ? { data: records.value, meta: meta.value } : undefined
    if (report.load) {
      const loaded = await report.load({ query: activeExportQuery(query), searchParameters, signal })
      signal.throwIfAborted()
      data = Array.isArray(loaded) ? loaded : loaded.data
    }
    const rows = await collectExportRows({
      data, firstPage, load: patch?.load ?? source.source?.load.bind(source.source) ?? source.load, query, searchParameters, signal,
      pageSize: report.pageSize ?? patch?.defaultPageSize, querySchema: patch?.querySchema ?? source.source?.querySchema ?? configuration.querySchema,
      recordIdentity: report.recordIdentity ?? recordIdentity.value ?? (typeof source.rowKey === 'function' ? source.rowKey : undefined),
      identityKey: typeof source.rowKey === 'string' ? source.rowKey : undefined,
    })
    const ctx = configuration.context ?? ({} as TContext)
    const baseFields = !patch?.columns && !patch?.labels && !patch?.context ? columnFields.value : resolveDisplayFields<TRecord, TContext>({ entries: configuration.columns, labels: configuration.labels, context: ctx, surface: 'table', formatters })
    const fields = baseFields.filter(f => patch?.columns !== undefined || columnPreferences.visibleKeys.value.includes(f.key))
    if (!fields.length) throw new Error('[loom] Export requires one visible column.')
    return createExportSnapshot({ sheetName: report.sheetName ?? uiDefaults.exportWorksheetLabel, mapValue: report.mapValue, kind: 'table', title: report.title ?? props.title, rows, context: ctx, config: configuration, fields })
  },
})
const exportControls = exportState.controls
watch(() => exportControls.value.error, err => { if (err) emit('export-error', err) })
const exportMenuItems = computed(() => [
  ...(exportControls.value.formats.includes('pdf') ? [{ name: uiDefaults.exportPdfLabel, action: exportControls.value.printPdf }] : []),
  ...(exportControls.value.formats.includes('xlsx') ? [{ name: uiDefaults.exportXlsxLabel, action: exportControls.value.openPreview }] : []),
  ...downloadOptions.value.map(o => ({ name: o.label, action: () => exportControls.value.runDownload(signal => o.run({ query: activeExportQuery(), signal })) })),
])
const singleDownloadOption = computed(() => (!exportControls.value.formats.length && exportMenuItems.value.length === 1 ? exportMenuItems.value[0] : undefined))
const customActions = computed<ListViewSlotActions<TRecord>>(() => ({
  ...routes.value, can: can.value, deleteRecord: deleteRecord.value ? deleteAction.run : undefined, deleteState: r => deleteAction.state(deleteKey(r)),
}))
</script>

<template>
  <section class="is-list-view flex flex-col gap-2">
    <DefineRowActions v-slot="{ record, can: rowCan, links, canDelete, identity, deleteState, deleteTitle, deleteMessage }">
      <div class="flex items-center justify-end gap-1" aria-label="Row actions">
        <template v-for="{ slot, icon, label, target } in links" :key="slot">
          <slot v-if="target" :name="slot" v-bind="{ record, can: rowCan, target }">
            <RouterLink v-slot="{ href, navigate }" custom :to="target"><IconButton variant="standard" as="a" v-bind="{ href }" :ariaLabel="label" @click.stop="navigate"><Icon :name="icon" size="base" /></IconButton></RouterLink>
          </slot>
        </template>
        <slot name="row-actions" v-bind="{ record }" />
        <slot v-if="canDelete" name="row-delete-action" v-bind="{ record, can: rowCan, deleteRecord: customActions.deleteRecord, deleteState }">
          <DeleteConfirmation v-if="identity !== undefined" :state="deleteState" show-error :title="deleteTitle" :message="deleteMessage" :open="deleteAction.openKey.value === identity" :confirm="() => deleteAction.confirm(record, identity)" @update:open="deleteAction.setOpen(identity, $event)">
            <IconButton variant="standard" tone="error" :ariaLabel="props.actionLabels?.delete ?? 'Delete'" :disabled="deleteState.pending" @click.stop><Icon name="delete-bin" size="base" /></IconButton>
          </DeleteConfirmation>
        </slot>
      </div>
    </DefineRowActions>
    <PageHeader :title="title ?? list?.title" :description="description ?? list?.description">
      <template v-if="$slots.header" #header><slot name="header" :export-controls="exportControls" /></template>
      <template v-if="$slots.title" #title><slot name="title" :export-controls="exportControls" /></template>
      <template v-if="$slots.description" #description><slot name="description" :export-controls="exportControls" /></template>
      <template #toolbar>
        <SearchBox class="min-w-0 flex-1 sm:w-72 sm:flex-none" :model-value="String(currentQuery.search ?? '')" @update:model-value="search => setQuery({ search: search || undefined, page: 1 })" />
        <ListFilterPopover v-if="props.filterControls !== 'slot' && popoverKeys.length" :session="filterSession" :sections="filters?.sections" :context="table.context" :exclude-keys="filters?.inlineKeys" :active-count="popoverActiveCount" :label="filters?.label" :reset-label="filters?.resetLabel" :apply="() => filterState.apply(true)" @reset="filterState.reset(true)" />
        <ListColumnsDialog v-if="showColumnControls" :columns="columnFields.filter(f => f.key !== tree?.treeColumn)" :visible-columns="columnPreferences.visibleKeys.value" @update:visible-columns="setVisibleColumns" @reset="columnPreferences.resetColumns">
          <template v-if="$slots['column-dialog']" #default><slot name="column-dialog" :columns="columnFields" :reset="columnPreferences.resetColumns" /></template>
        </ListColumnsDialog>
        <slot v-if="exportControls.available" name="export-action" :export-controls="exportControls">
          <IconButton v-if="singleDownloadOption" variant="standard" :ariaLabel="singleDownloadOption.name" :disabled="exportControls.disabled" @click="singleDownloadOption.action"><Icon name="download" size="base" /></IconButton>
          <Menu v-else>
            <MenuTrigger as-child :disabled="exportControls.disabled"><IconButton type="button" variant="standard" :ariaLabel="uiDefaults.exportLabel" :disabled="exportControls.disabled"><Icon name="download" size="base" /></IconButton></MenuTrigger>
            <MenuContent align="end" side="top" :side-offset="8" class="w-56"><MenuItem v-for="item in exportMenuItems" :key="item.name" @select="item.action">{{ item.name }}</MenuItem></MenuContent>
          </Menu>
        </slot>
        <slot name="toolbar" :export-controls="exportControls" v-bind="filterSlotProps" />
      </template>
      <template v-if="createTarget || $slots['header-actions']" #header-actions>
        <slot v-if="$slots['header-actions']" name="header-actions" :export-controls="exportControls" />
        <RouterLink v-if="createTarget" v-slot="{ href, navigate }" :to="createTarget" custom>
          <Button as="a" v-bind="{ href }" @click="navigate"><template #leading><Icon name="add" /></template>{{ props.actionLabels?.create ?? 'Create' }}</Button>
        </RouterLink>
      </template>
      <template v-if="exportControls.error || filterError || $slots['inline-filters']" #subbar>
        <p v-if="exportControls.error" role="alert" class="break-words text-sm text-error">{{ exportControls.error.message }}</p>
        <p v-if="filterError" role="alert" class="break-words text-sm text-error">{{ filterError }}</p>
        <div v-if="$slots['inline-filters']" class="flex flex-wrap items-center gap-2"><slot name="inline-filters" v-bind="filterSlotProps" /></div>
      </template>
    </PageHeader>
    <slot name="above-body" v-bind="{ ...filterSlotProps, context, loading, error, query: currentQuery }" />
    <component :is="props.bodyVariant === 'plain' ? 'div' : Card" v-bind="props.bodyVariant === 'plain' ? { class: 'is-list-view-body flex flex-col gap-2' } : { variant: 'outlined', class: 'bg-surface-container gap-0 p-0' }">
      <slot name="body" v-bind="{ ...collectionScope, table: content, setQuery, replaceQuery, exportControls }">
        <div :class="props.bodyVariant === 'plain' ? '' : 'p-3 sm:p-4'">
          <TableContent :key="treeSearch" v-bind="content" :tree="treeOptions" :visible-columns="columnPreferences.visibleKeys.value" :column-sizing="columnPreferences.sizes.value" @update:query="setQuery" @update:column-sizing="columnPreferences.setSizes" @update:expanded-keys="emit('update:expandedKeys', $event)" @row-reorder="emit('row-reorder', $event)">
            <template v-if="$slots.collection" #collection="slotCollection"><slot name="collection" v-bind="{ ...slotCollection, setQuery, replaceQuery, actions: customActions, rowActions: RowActions, exportControls }" /></template>
            <template v-if="hasRowActions()" #row-actions="{ record }"><RowActions :record="record" /></template>
            <template v-for="name in Object.keys(slots).filter(n => !viewSlots.has(n))" :key="name" #[name]="scope"><slot :name="name" v-bind="scope ?? {}" /></template>
          </TableContent>
        </div>
      </slot>
      <footer v-if="$slots.footer" :class="props.bodyVariant === 'plain' ? 'pt-2' : 'border-t border-outline-variant px-5 py-3'"><slot name="footer" :export-controls="exportControls" /></footer>
    </component>
  </section>
  <ExportPreview v-if="exportState.open.value || exportState.snapshot.value" :state="exportState" :output-formats="['xlsx']" />
</template>
