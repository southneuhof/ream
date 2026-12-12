<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TFilterInput extends object = Partial<TQuery>, TContext extends object = Readonly<Record<string, unknown>>, TId extends RecordIdentity = RecordIdentity, TFilterOutput extends Partial<TQuery> = Partial<TQuery>">
import { computed, h, nextTick, ref, watch, type FunctionalComponent } from "vue"
import { createReusableTemplate } from "@vueuse/core"
import type { CollectionSlotProps, RowReorderPayload, TableContentProps, TableProps } from "../core/contracts"
import type { FormDraft, FormDraftSnapshot } from "../../forms/contracts"
import type { QueryValues } from "../../query/contracts"
import type { SchemaParseResult } from "../../schemas/contracts"
import type { SchemaIssue } from "../../contracts/results"
import type { ListFilterField, ListFilterFieldOption, ListViewActions, ListViewDeleteState, ListViewProps, ListViewSlotActions, RouteTarget } from "./contracts"
import { useRouter } from "vue-router"
import { resolveDisplayFields } from "../../display/resolveDisplay"
import { coerceQueryValues } from "../../query/namespace"
import { stableValue } from "../../query/keys"
import { checkIdentityValue } from "../../resources/identity"
import type { RecordIdentity } from "../../contracts/load"
import { resourceFields } from "../../resources/fields"
import { sourceScope } from "../../resources/source"
import { routeTarget, useResource } from "../../resources/useResource"
import TableContent from "../core/TableContent.vue"
import { collectionContent, useCollection } from "../core/useCollection"
import { useFrameworkAdapters } from "../../adapters/projectAdapters"
import { useDisplayFormatters } from "../../display/formatters"
import { useFormDraft } from "../../forms/useFormDraft"
import { equalValue, snapshotDraft } from "../../forms/draft"
import { Button, Card, IconButton, Menu, MenuContent, MenuItem, MenuTrigger } from '@southneuhof/loom-m3-vue'
import Icon from "../base/Icon.vue"
import SearchBox from "../inputs/SearchBox.vue"
import { useExport } from '../../exports/useExport'
import { composeSourceGuards } from '../../resources/sourceGuard'
import { collectExportRows } from '../../exports/collectRows'
import { createExportSnapshot, mergeReportConfiguration } from '../../exports/document'
import type { ExportControls } from '../../exports/contracts'
import ExportPreview from '../../exports/ExportPreview.vue'
import { useTablePreferences } from "../core/useTablePreferences"
import DeleteConfirmation from "./DeleteConfirmation.vue"
import PageHeader from "./PageHeader.vue"
import ListFilterPopover from "./ListFilterPopover.vue"
import ListColumnsDialog from "./ListColumnsDialog.vue"
import { useFrameworkUiDefaults } from "../../defaults/uiDefaults"
import { withCurrentQuery } from "./routeQuery"
import { useDeleteAction } from "./useDeleteAction"

const props = withDefaults(defineProps<ListViewProps<TRecord, TQuery, TFilterInput, TContext, TId, TFilterOutput>>(), { columnControls: true, createRoute: undefined, detailRoute: undefined, updateRoute: undefined, export: undefined })
const router = useRouter()
const { access } = useFrameworkAdapters()
const formatters = useDisplayFormatters()
const resourceApi = useResource(() => props.resource)
const uiDefaults = useFrameworkUiDefaults()
const emit = defineEmits<{
  (event: "update:query", query: QueryValues): void
  (event: "export-error", error: unknown): void
  (event: "update:expandedKeys", keys: readonly string[]): void
  (event: "row-reorder", payload: RowReorderPayload<TRecord>): void
}>()
const slots = defineSlots<{
  [name: `cell:${string}`]: (props: { value: unknown; record: TRecord; field: unknown; index: number }) => unknown
  collection?: (props: CollectionSlotProps<TRecord, TQuery> & { actions?: ListViewSlotActions<TRecord>; rowActions: typeof RowActions; exportControls: ExportControls }) => unknown
  "row-actions-view"?: (props: { record: TRecord; can?: ListViewActions<TRecord>["can"]; target: RouteTarget }) => unknown
  "row-actions-edit"?: (props: { record: TRecord; can?: ListViewActions<TRecord>["can"]; target: RouteTarget }) => unknown
  "row-actions-delete"?: (props: { record: TRecord; can?: ListViewActions<TRecord>["can"]; deleteRecord?: ListViewSlotActions<TRecord>["deleteRecord"]; deleteState: ListViewDeleteState }) => unknown
  "create-action"?: (props: { can?: ListViewActions<TRecord>["can"]; target: RouteTarget }) => unknown
  "resource-action"?: (props: { exportControls: ExportControls }) => unknown
  "export-action"?: (props: { exportControls: ExportControls }) => unknown
  "column-dialog"?: (props: { columns: typeof columnFields.value; reset: () => void }) => unknown
  header?: (props: { exportControls: ExportControls }) => unknown
  empty?: () => unknown
  "inline-filters"?: (props: FilterSlotProps) => unknown
  context?: (props: ListViewContextSlotProps) => unknown
  toolbar?: (props: { exportControls: ExportControls } & FilterSlotProps) => unknown
  body?: (props: CollectionSlotProps<TRecord, TQuery> & { setQuery: (patch: QueryValues) => void; replaceQuery: (values: QueryValues) => void; table: TableContentProps<TRecord, TQuery, TContext>; exportControls: ExportControls }) => unknown
  footer?: (props: { exportControls: ExportControls }) => unknown
  "row-actions"?: (props: { record: TRecord }) => unknown
}>()

type FilterSlotProps = {
  draft: FormDraftSnapshot<TFilterInput>
  issues: readonly SchemaIssue[]
  validating: boolean
  setValue: <K extends Extract<keyof TFilterInput, string>>(key: K, value: TFilterInput[K]) => void
  validate: () => Promise<SchemaParseResult<TFilterOutput> | undefined>
  reset: () => Promise<void>
  setError: (key: Extract<keyof TFilterInput, string>, message: string | undefined) => void
  errorFor: (key: Extract<keyof TFilterInput, string>) => string | undefined
  touched: (key: Extract<keyof TFilterInput, string>) => boolean
  touch: (key: Extract<keyof TFilterInput, string>) => void
  field: <K extends Extract<keyof TFilterInput, string>>(key: K) => ListFilterField<TFilterInput[K]>
}
type ListViewContextSlotProps = FilterSlotProps & CollectionStatus & { query: QueryValues }
const list = computed(() => props.resource?.list)
const table = computed<TableProps<TRecord, TQuery, TContext>>(() => {
  const resource = props.resource
  const operation = list.value
  const base = props.table
  if (base) return { ...base, namespace: base.namespace ?? 'table', pagination: base.pagination ?? 'always' }
  if (!resource || !operation) throw new Error('[loom] ListView requires a table or a list resource.')
  const { load, scope, columns, labels, querySchema, sourceGuard, ...presentation } = operation
  const fields = resourceFields(resource.fields, columns, field => field.display, labels)
  return {
    ...presentation, columns: fields.entries, labels: fields.labels, context: props.context ?? operation.context,
    namespace: props.namespace ?? operation.namespace ?? resource.key, pagination: operation.pagination ?? 'always',
    query: props.query ?? operation.query, resource: resource.key,
    source: { key: resource.key, operation: 'list', scope: { ...scope, ...props.scope }, querySchema, load },
    sourceGuard: {
      beforeLoad(request) { resourceApi.requireAccess('list'); sourceGuard?.beforeLoad(request) },
      record(record) { sourceGuard?.record(record) },
    },
  }
})
const collection = useCollection<TRecord, TQuery>(() => table.value, { onUpdateQuery: onTableQuery })
const { records, meta, context, loading, error, empty, refresh, updateQuery: setQuery, replaceQuery } = collection
const currentQuery = computed<QueryValues>(() => collection.query.value as QueryValues)
const treeSearch = computed(() => props.tree?.expandOnSearch ? String(currentQuery.value.search ?? '') : '')
const treeOptions = computed(() => props.tree && treeSearch.value
  ? { ...props.tree, defaultExpandedKeys: 'all' as const }
  : props.tree)
const readReady = computed(() => !loading.value && !error.value)
const content = computed(() => collectionContent(table.value, collection))
const preserveQuery = (target?: RouteTarget) => target === undefined ? undefined : withCurrentQuery(target, router)
const routes = computed(() => {
  const resource = props.resource
  const createRoute = props.createRoute ?? list.value?.createRoute ?? routeTarget(resource?.create?.route)
  const detailRoute = props.detailRoute ?? list.value?.detailRoute
  const updateRoute = props.updateRoute ?? list.value?.updateRoute
  const rowRoute = (route: typeof detailRoute, operation: 'detail' | 'update') => {
    if (route === false || (!route && !resource?.[operation]?.route)) return undefined
    return (record: TRecord) => preserveQuery(route ? route(record) : routeTarget(resource?.[operation]?.route, resource?.identity(record)))
  }
  return { createRoute: preserveQuery(createRoute || undefined), detailRoute: rowRoute(detailRoute, 'detail'), updateRoute: rowRoute(updateRoute, 'update') }
})
const can = computed(() => props.can ?? (props.resource ? resourceApi.can : undefined))
const deleteRecord = computed(() => props.deleteRecord ?? (props.resource?.delete ? resourceApi.deleteRecord : undefined))
const recordIdentity = computed(() => props.recordIdentity ?? props.resource?.identity)
const exportConfig = computed(() => props.export ?? props.resource?.exports?.list)
const hasRowActions = () => Boolean(slots['row-actions'] || routes.value.detailRoute || routes.value.updateRoute || deleteRecord.value)
type CollectionStatus = Pick<CollectionSlotProps<TRecord, TQuery>, 'context' | 'loading' | 'error'>
const defaults = () => ({ page: 1, pageSize: table.value.defaultPageSize ?? 10 })
declaredFilterQueryKeys()
const initialFilters = props.filters
const filterSession = initialFilters ? useFormDraft({
  definition: () => props.filters ?? initialFilters,
  initial: () => [filterDraftFromQuery(currentQuery.value)],
  context: () => table.value.context ?? {} as TContext,
  disabled: () => false,
}) : undefined

function normalizeFilterOptions(data: unknown): readonly ListFilterFieldOption[] {
  if (!Array.isArray(data)) return []
  const items: ListFilterFieldOption[] = []
  for (const item of data) {
    if (typeof item === "string" || typeof item === "number") {
      const value = String(item)
      items.push({ id: value, label: value })
      continue
    }
    if (typeof item !== "object" || item === null) continue
    const rawId = Reflect.get(item, "id") ?? Reflect.get(item, "value")
    if (rawId === undefined || rawId === null) continue
    const rawLabel = Reflect.get(item, "label") ?? Reflect.get(item, "name") ?? Reflect.get(item, "title") ?? rawId
    items.push({ id: String(rawId), label: String(rawLabel) })
  }
  return items
}

function filterField<K extends Extract<keyof TFilterInput, string>>(key: K): ListFilterField<TFilterInput[K]> {
  const field = filterSession?.fieldFor(key)
  const label = field?.label ?? key
  const props = field?.props ?? {}
  const placeholder = typeof props.placeholder === "string" && props.placeholder ? props.placeholder : label
  const value = filterSession?.controlValue(key) as TFilterInput[K] | undefined
  const setValue = (next: TFilterInput[K] | undefined) => filterSession?.setValue(key, next)
  const error = filterSession?.issueFor(key)
  return {
    key, label, value, setValue, error, props, touched: filterSession?.touchedField(key) ?? false,
    input: { ...props, placeholder, 'aria-label': label, modelValue: value, 'onUpdate:modelValue': setValue, error },
    options: normalizeFilterOptions(props.data),
  }
}

const inlineKeySet = computed(() => new Set<string>(props.filters?.inlineKeys ?? []))
const popoverFieldKeys = computed(() => Object.keys(props.filters?.fields ?? {}).filter((key) => !inlineKeySet.value.has(key)))
const showFilterPopover = computed(() => Boolean(props.filters && props.filterControls !== "slot" && popoverFieldKeys.value.length > 0))
const popoverActiveCount = computed(() => [...declaredFilterQueryKeys()].filter((key) => !inlineKeySet.value.has(key) && currentQuery.value[key] !== undefined).length)
const createTarget = computed(() => routes.value.createRoute && can.value?.("create") !== false ? routes.value.createRoute : undefined)

const emptyDraft = snapshotDraft<TFilterInput>({})
const filterSlotProps = computed<FilterSlotProps>(() => ({
  draft: filterSession?.draft.value ?? emptyDraft,
  issues: filterSession?.issues.value ?? [],
  validating: filterSession?.validating.value ?? false,
  setValue: (key, value) => filterSession?.setValue(key, value),
  validate: async () => filterSession?.validate(),
  reset: resetFilters,
  setError: (key, message) => filterSession?.setControlError(key, message),
  errorFor: (key) => filterSession?.issueFor(key),
  touched: (key) => filterSession?.touchedField(key) ?? false,
  touch: (key) => filterSession?.touch(key),
  field: filterField,
}))
let filterValidation = 0
let pendingFilterQuery: QueryValues | undefined

function onTableQuery(values: QueryValues) {
  filterValidation += 1
  emit("update:query", values)
}

watch(currentQuery, (values) => {
  filterValidation += 1
  const echo = pendingFilterQuery && equalValue(values, pendingFilterQuery)
  pendingFilterQuery = undefined
  if (!echo) filterSession?.replaceBaseline([filterDraftFromQuery(values)])
}, { deep: true })

watch(() => props.filters, (definition) => {
  filterValidation += 1
  if (definition) {
    declaredFilterQueryKeys()
    filterSession?.replaceBaseline([filterDraftFromQuery(currentQuery.value)], "initialize")
  }
})

function filterDraftFromQuery(query: Readonly<QueryValues>): FormDraft<TFilterInput> {
  return { ...(props.filters?.defaults ?? {}), ...(props.filters?.toDraft(query) ?? {}) }
}

function declaredFilterQueryKeys(): Set<string> {
  const keys = new Set<string>(props.filters?.queryKeys ?? [])
  if (keys.has('page')) throw new Error('[loom][SURFACE_OPTION_INVALID] filters.queryKeys cannot include the reserved ListView query key "page".')
  return keys
}

async function validateAndCommitFilters(skipUnchanged = false) {
  if (!props.filters) return false
  const validation = ++filterValidation
  await nextTick()
  if (validation !== filterValidation) return false
  filterSession?.settle()
  const result = await filterSession?.validate()
  if (!result?.success || validation !== filterValidation) return false

  const queryKeys = declaredFilterQueryKeys()
  const undeclaredKey = Object.keys(result.data).find((key) => !queryKeys.has(key))
  if (undeclaredKey) throw new Error(`[loom][SURFACE_OPTION_INVALID] ListView filter output key "${undeclaredKey}" is not declared in filters.queryKeys.`)

  const query = { ...currentQuery.value }
  for (const key of queryKeys) delete query[key]
  for (const [key, value] of Object.entries(result.data)) if (value !== undefined) query[key] = value
  if (skipUnchanged && equalValue(query, currentQuery.value)) return true
  query.page = 1
  pendingFilterQuery = coerceQueryValues(query, defaults())
  replaceQuery(query)
  return true
}

async function resetFilters() {
  if (!filterSession) return
  filterSession.reset()
  filterSession.settle()
  await validateAndCommitFilters()
}

async function resetPopoverFilters() {
  if (!filterSession) return
  if (!inlineKeySet.value.size) return resetFilters()
  const defaults: Readonly<Record<string, unknown>> = props.filters?.defaults ?? {}
  for (const key of popoverFieldKeys.value) filterSession.setValue(key, defaults[key])
  await validateAndCommitFilters()
}

if (filterSession) {
  watch(filterSession.editVersion, () => validateAndCommitFilters(), { flush: "sync" })
  filterSession.start()
}

const viewSlots = new Set([
  'header', 'inline-filters', 'body', 'collection', 'create-action', 'resource-action', 'export-action', 'column-dialog',
  'row-actions-view', 'row-actions-edit', 'row-actions-delete', 'footer', 'row-actions', 'context', 'toolbar',
])
const passthroughSlots = () => Object.keys(slots).filter(name => !viewSlots.has(name))
const columnFields = computed(() =>
  resolveDisplayFields({ entries: table.value.columns, labels: table.value.labels, context: table.value.context, surface: "table", formatters }),
)
const columnKeys = computed(() => columnFields.value.map((field) => field.key))
const columnPreferences = useTablePreferences(() => table.value.namespace, columnKeys, () => table.value.minColumnWidth ?? 96)
function setVisibleColumns(next: string[]) {
  if (hasRowActions() || !columnKeys.value.length || columnKeys.value.some(key => next.includes(key))) columnPreferences.setVisible(next)
}

const resetColumns = columnPreferences.resetColumns

function deleteKey(record: TRecord) {
  const identify = recordIdentity.value
  if (!identify || !deleteRecord.value) return undefined
  const value = identify(record)
  checkIdentityValue(table.value.resource ?? "ListView", "delete", value)
  return JSON.stringify([table.value.resource, stableValue(value)])
}

const deleteAction = useDeleteAction({
  scope: [() => table.value.resource, () => recordIdentity.value],
  key: deleteKey,
  action: () => deleteRecord.value,
  readReady: () => readReady.value,
})

function rowActionBindings(record: TRecord) {
  const { detailRoute, updateRoute } = routes.value
  const allowed = can.value
  const canDelete = !!deleteRecord.value && allowed?.('delete', record) !== false
  const key = canDelete ? deleteKey(record) : undefined
  return {
    record, can: allowed, canDelete, identity: key, deleteState: deleteAction.state(key),
    links: [
      { slot: 'row-actions-view', icon: 'eye', label: props.actionLabels?.view ?? 'View', target: detailRoute && allowed?.('detail', record) !== false ? detailRoute(record) : undefined },
      { slot: 'row-actions-edit', icon: 'edit', label: props.actionLabels?.edit ?? 'Edit', target: updateRoute && allowed?.('update', record) !== false ? updateRoute(record) : undefined },
    ] as const,
  }
}

const [DefineRowActions, ReuseRowActions] = createReusableTemplate<ReturnType<typeof rowActionBindings>>({ inheritAttrs: false })
const RowActions: FunctionalComponent<{ record: TRecord }> = ({ record }) => h(ReuseRowActions, rowActionBindings(record))

const exportConfiguration = computed(() => {
  const configuration = typeof exportConfig.value === 'object' ? exportConfig.value : {}
  const filename = typeof configuration.filename === 'function' ? configuration.filename({ query: activeExportQuery() }) : configuration.filename
  return { ...configuration, filename: filename ?? `${table.value.namespace ?? 'export'}-${Date.now()}`.replace(/[^a-zA-Z0-9._-]/g, '-'), orientation: configuration.orientation ?? 'landscape' as const }
})
const downloadOptions = computed(() => exportConfiguration.value.downloads ?? [])
const exportState = useExport({
  available: () => exportConfig.value !== false && (props.exportAccess?.() ?? true) && (!props.resource || resourceApi.can('list')) && (exportConfiguration.value.permission === undefined || access.allows({ operation: 'list', permission: exportConfiguration.value.permission })) && Boolean(table.value.data || table.value.load || table.value.source || downloadOptions.value.length > 0),
  hasDownloads: () => downloadOptions.value.length > 0,
  source: () => [table.value, currentQuery.value, exportConfig.value, columnPreferences.visibleKeys.value],
  configuration: exportConfiguration,
  async prepare(signal) {
    const source = table.value
    const report = exportConfiguration.value
    const patch = report.table
    const configuration = mergeReportConfiguration(source, patch)
    if (patch?.load && patch.load !== source.load && !source.sourceGuard) throw new Error('[loom] Export loader must be installed on the effective view source so its access and scope guards are preserved.')
    const changesQuery = patch?.query && Object.entries(patch.query).some(([key, value]) => JSON.stringify(stableValue(value)) !== JSON.stringify(stableValue(Reflect.get(currentQuery.value, key))))
    const changesData = patch?.data !== undefined && patch.data !== source.data
    if ((changesQuery || changesData) && !source.sourceGuard) throw new Error('[loom] Export source overrides require the effective sourceGuard.')
    const sourceGuard = source.sourceGuard && patch?.sourceGuard ? composeSourceGuards(source.sourceGuard, patch.sourceGuard) : source.sourceGuard ?? patch?.sourceGuard
    const query = { ...currentQuery.value, ...patch?.query } as TQuery
    const searchParameters = sourceScope(undefined, { ...patch?.searchParameters, ...source.source?.scope, ...source.searchParameters })
    let data = patch?.load ? undefined : patch?.data ?? source.data
    const firstPage = !report.load && !patch?.load && !patch?.query && !patch?.searchParameters && !patch?.querySchema && !source.reorderable
      && readReady.value && Number(currentQuery.value.page) === 1 ? { data: records.value, meta: meta.value } : undefined
    if (report.load) {
      if (!source.sourceGuard) throw new Error('[loom] An alternate export loader requires the effective sourceGuard.')
      const activeQuery = Object.fromEntries(Object.entries(query).filter(([key]) => key !== 'page' && key !== 'pageSize'))
      const loadContext = { query: activeQuery as TQuery, searchParameters, signal }
      sourceGuard?.beforeLoad(loadContext)
      const loaded = await report.load(loadContext)
      signal.throwIfAborted()
      data = Array.isArray(loaded) ? loaded : loaded.data
    }
    const rowKey = source.rowKey
    const identify = report.recordIdentity ?? recordIdentity.value ?? (typeof rowKey === 'function' ? rowKey : undefined)
    const read = source.source
    const load = patch?.load ?? (read ? (context: Parameters<typeof read.load>[0]) => read.load(context) : source.load)
    const rows = await collectExportRows({
      data, firstPage, load, sourceGuard, query, searchParameters, signal,
      pageSize: report.pageSize ?? patch?.defaultPageSize,
      querySchema: patch?.querySchema ?? read?.querySchema ?? configuration.querySchema,
      recordIdentity: identify,
      identityKey: typeof rowKey === 'string' ? rowKey : undefined,
    })
    const context = configuration.context ?? ({} as TContext)
    const fields = resolveDisplayFields<TRecord, TContext>({ entries: configuration.columns, labels: configuration.labels, context, surface: 'table', formatters }).filter(field => patch?.columns !== undefined || columnPreferences.visibleKeys.value.includes(field.key))
    if (!fields.length) throw new Error('[loom] Export requires one visible column.')
    return createExportSnapshot({ sheetName: report.sheetName ?? uiDefaults.exportWorksheetLabel, mapValue: report.mapValue, kind: 'table', title: report.title ?? props.title, rows, context, config: configuration, fields })
  },
})
const exportControls = exportState.controls
watch(() => exportControls.value.error, error => { if (error) emit("export-error", error) })
function activeExportQuery(): TQuery {
  const { page: _page, pageSize: _limit, ...query } = currentQuery.value
  return query as TQuery
}
const exportMenuItems = computed(() => [
  ...(exportControls.value.formats.includes('pdf') ? [{ name: uiDefaults.exportPdfLabel, action: exportControls.value.printPdf }] : []),
  ...(exportControls.value.formats.includes('xlsx') ? [{ name: uiDefaults.exportXlsxLabel, action: exportControls.value.openPreview }] : []),
  ...downloadOptions.value.map((option) => ({
    name: option.label,
    action: () => exportControls.value.runDownload((signal) => option.run({ query: activeExportQuery(), signal })),
  })),
])
const singleDownloadOption = computed(() =>
  exportControls.value.formats.length === 0 && downloadOptions.value.length === 1 ? downloadOptions.value[0] : undefined,
)

const customActions = computed<ListViewSlotActions<TRecord>>(() => ({
  ...routes.value,
  can: can.value,
  deleteRecord: deleteRecord.value ? deleteAction.run : undefined,
  deleteState: (record) => deleteAction.state(deleteKey(record)),
}))
</script>

<template>
  <section class="is-list-view flex flex-col gap-2">
    <DefineRowActions v-slot="{ record, can, links, canDelete, identity, deleteState }">
      <div class="flex items-center justify-end gap-1" aria-label="Row actions">
        <template v-for="{ slot, icon, label, target } in links" :key="slot">
          <slot v-if="target" :name="slot" v-bind="{ record, can, target }">
            <RouterLink v-slot="{ href, navigate }" custom :to="target">
              <IconButton variant="standard" as="a" v-bind="{ href }" :ariaLabel="label" @click.stop="navigate"><Icon :name="icon" size="base" /></IconButton>
            </RouterLink>
          </slot>
        </template>
        <template v-if="canDelete">
          <slot name="row-actions-delete" v-bind="{ record, can, deleteRecord: customActions.deleteRecord, deleteState }">
            <DeleteConfirmation v-if="identity !== undefined" :state="deleteState" show-error
              :open="deleteAction.openKey.value === identity" :confirm="() => deleteAction.confirm(record, identity)"
              @update:open="deleteAction.setOpen(identity, $event)">
              <IconButton variant="standard" tone="error" :ariaLabel="props.actionLabels?.delete ?? 'Delete'" :disabled="deleteState.pending" @click.stop>
                <Icon name="delete-bin" size="base" />
              </IconButton>
            </DeleteConfirmation>
          </slot>
        </template>
        <slot name="row-actions" v-bind="{ record }" />
      </div>
    </DefineRowActions>
    <PageHeader :title="title ?? list?.title" :description="description ?? list?.description">
      <template v-if="$slots.header" #header><slot name="header" :export-controls="exportControls" /></template>

      <template #toolbar>
        <SearchBox class="min-w-0 flex-1 sm:w-72 sm:flex-none" :model-value="String(currentQuery.search ?? '')"
          @update:model-value="search => setQuery({ search: search || undefined, page: 1 })" />
        <ListFilterPopover v-if="showFilterPopover" :session="filterSession" :sections="filters?.sections" :context="table.context"
          :exclude-keys="filters?.inlineKeys" :active-count="popoverActiveCount" :label="filters?.label" :reset-label="filters?.resetLabel"
          :apply="() => validateAndCommitFilters(true)" @reset="resetPopoverFilters" />
        <ListColumnsDialog v-if="columnControls" :columns="columnFields.filter(field => field.key !== tree?.treeColumn)" :visible-columns="columnPreferences.visibleKeys.value"
          @update:visible-columns="setVisibleColumns" @reset="resetColumns">
          <template v-if="$slots['column-dialog']" #default>
            <slot name="column-dialog" :columns="columnFields" :reset="resetColumns" />
          </template>
        </ListColumnsDialog>
        <slot v-if="exportControls.available" name="export-action" :export-controls="exportControls">
          <IconButton v-if="singleDownloadOption" variant="standard" :ariaLabel="singleDownloadOption.label" :disabled="exportControls.disabled"
            @click="exportControls.runDownload(signal => singleDownloadOption!.run({ query: activeExportQuery(), signal }))">
            <Icon name="download" size="base" />
          </IconButton>
          <Menu v-else>
            <MenuTrigger as-child :disabled="exportControls.disabled">
              <IconButton type="button" variant="standard" :ariaLabel="uiDefaults.exportLabel" :disabled="exportControls.disabled">
                <Icon name="download" size="base" />
              </IconButton>
            </MenuTrigger>
            <MenuContent align="end" side="top" :side-offset="8" class="w-56">
              <MenuItem v-for="item in exportMenuItems" :key="item.name" @select="item.action">{{ item.name }}</MenuItem>
            </MenuContent>
          </Menu>
        </slot>
        <slot name="toolbar" :export-controls="exportControls" v-bind="filterSlotProps" />
      </template>

      <template v-if="createTarget || $slots['resource-action']" #controls>
        <slot v-if="$slots['resource-action']" name="resource-action" :export-controls="exportControls" />
        <slot v-if="createTarget" name="create-action" v-bind="{ can, target: createTarget }">
          <RouterLink v-slot="{ href, navigate }" :to="createTarget" custom>
            <Button as="a" v-bind="{ href }" @click="navigate">
              <template #leading><Icon name="add" /></template>{{ props.actionLabels?.create ?? 'Create' }}
            </Button>
          </RouterLink>
        </slot>
      </template>

      <template v-if="exportControls.error || $slots['inline-filters']" #subbar>
        <p v-if="exportControls.error" role="alert" class="break-words text-sm text-error">{{ exportControls.error.message }}</p>
        <div v-if="$slots['inline-filters']" class="flex flex-wrap items-center gap-2">
          <slot name="inline-filters" v-bind="filterSlotProps" />
        </div>
      </template>
    </PageHeader>

    <slot name="context" v-bind="{ ...filterSlotProps, context, loading, error, query: currentQuery }" />

    <component :is="props.bodyVariant === 'plain' ? 'div' : Card"
      v-bind="props.bodyVariant === 'plain' ? { class: 'is-list-view-body flex flex-col gap-2' } : { variant: 'outlined', class: 'bg-surface-container gap-0 p-0' }">
      <slot name="body" v-bind="{ table: content, records, meta, context, loading, error, empty, query: collection.query.value, refresh, updateQuery: setQuery, setQuery, replaceQuery, exportControls }">
        <div :class="props.bodyVariant === 'plain' ? '' : 'p-3 sm:p-4'">
          <TableContent :key="treeSearch" v-bind="content" :tree="treeOptions" :visible-columns="columnPreferences.visibleKeys.value" :column-sizing="columnPreferences.sizes.value"
            @update:query="setQuery" @update:visible-columns="setVisibleColumns" @update:column-sizing="columnPreferences.setSizes"
            @update:expanded-keys="emit('update:expandedKeys', $event)"
            @row-reorder="emit('row-reorder', $event)">
            <template v-if="$slots.collection" #collection="collection">
              <slot name="collection" v-bind="{ ...collection, setQuery, replaceQuery, actions: customActions, rowActions: RowActions, exportControls }" />
            </template>
            <template v-if="hasRowActions()" #row-actions="{ record }"><RowActions :record="record" /></template>
            <template v-for="name in passthroughSlots()" :key="name" #[name]="scope">
              <slot :name="name" v-bind="scope ?? {}" />
            </template>
          </TableContent>
        </div>
      </slot>

      <footer v-if="$slots.footer" :class="props.bodyVariant === 'plain' ? 'pt-2' : 'border-t border-outline-variant px-5 py-3'">
        <slot name="footer" :export-controls="exportControls" />
      </footer>
    </component>
  </section>
  <ExportPreview v-model="exportState.open.value" v-model:target="exportState.target.value" :snapshot="exportState.snapshot.value" :configuration="exportState.configuration.value" :controls="exportControls" :output-formats="['xlsx']" @error="exportState.reportError" />
</template>
