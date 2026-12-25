<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, defineAsyncComponent, proxyRefs, ref, shallowRef, watch } from 'vue'
import { functionalUpdate, getCoreRowModel, getExpandedRowModel, useVueTable, type Column, type ColumnDef, type ColumnSizingState, type Header, type Row, type VisibilityState } from '@tanstack/vue-table'
import { createReusableTemplate, useResizeObserver } from '@vueuse/core'
import { IconButton, Select, SelectContent, SelectItem, SelectTrigger } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import DisplayValue from '../../display/DisplayValue.vue'
import { useDisplayFormatters } from '../../display/formatters'
import { displayFieldForRecord, formatDisplayValue, readDisplayValue, resolveDisplayFields, type ResolvedDisplayField } from '../../display/resolveDisplay'
import { collectionFilters, type QueryValues } from '../../query/client'
import { createSchemaRuntime, schemaOutputKeys, schemaSortValues } from '../../schemas'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import type { TableContentProps, TableFooterRow, TreePresentationOptions, TreeRowScope, TreeTableEvents } from './contracts'
import TableFooterRows from './TableFooterRows.vue'
import { useTablePreferences } from './useTablePreferences'
import { useTreeTableState } from './useTreeTableState'

const Draggable = defineAsyncComponent(() => import('vuedraggable'))
const props = withDefaults(defineProps<TableContentProps<TRecord, TQuery, TContext> & { tree?: TreePresentationOptions<TRecord> }>(), {
  pagination: 'always', pageSizeOptions: () => [10, 25, 50, 100], defaultPageSize: 10, minColumnWidth: 96, maxColumnWidth: 360,
})
const emit = defineEmits<TreeTableEvents<TRecord>>()
const slots = defineSlots<{ [name: string]: unknown }>()
const formatters = useDisplayFormatters()
const uiDefaults = useFrameworkUiDefaults()
const { hierarchy, updateExpandedKeys, registerRow, commands } = useTreeTableState(props, keys => emit('update:expandedKeys', keys))
defineExpose(commands)

type RowBindings = { row: Row<TRecord>; index: number; tree?: TreeRowScope<TRecord>['tree'] }
type ColumnMeta = { field: ResolvedDisplayField<TRecord, TContext> }
const [DefineRow, RenderRow] = createReusableTemplate<RowBindings>({ inheritAttrs: false })
const tableContext = computed(() => (props.context ?? {}) as TContext)
const activeQuery = computed(() => props.query as unknown as QueryValues)
const fields = computed(() => resolveDisplayFields({
  surface: 'table', formatters, entries: props.columns, labels: props.labels, context: tableContext.value,
  recordKeys: props.schema && schemaOutputKeys(props.schema),
  queryKeys: props.querySchema && createSchemaRuntime(props.querySchema).inputKeys,
  querySortKeys: props.querySchema && schemaSortValues(props.querySchema),
}))
const fieldKeys = computed(() => fields.value.map(f => f.key))
const preferences = useTablePreferences(() => props.namespace, fieldKeys, () => props.minColumnWidth, {
  visibility: () => props.visibleColumns === undefined, sizing: () => props.columnSizing === undefined,
})
const columnVisibility = computed<VisibilityState>(() => {
  const visible = new Set(props.visibleColumns ?? preferences.visibleKeys.value)
  if (hierarchy.value) visible.add(hierarchy.value.treeColumn)
  return Object.fromEntries(fieldKeys.value.map(k => [k, visible.has(k)]))
})
const resizeDraft = shallowRef<ColumnSizingState>()
const columnSizing = computed(() => resizeDraft.value ?? props.columnSizing ?? preferences.sizes.value)
const orderedRows = shallowRef<TRecord[]>([])
watch(() => props.records, records => { orderedRows.value = [...records] }, { immediate: true })
const tableData = computed(() => (props.reorderable ? orderedRows.value : props.records))
const pagination = computed(() => ({ pageIndex: Math.max(0, Number(activeQuery.value.page ?? 1) - 1), pageSize: Number(activeQuery.value.pageSize ?? props.defaultPageSize) }))
const showPagination = computed(() => !props.reorderable && props.meta?.totalPage != null && props.pagination !== false && (props.pagination === 'always' || props.meta.totalPage > 1))
const pageSizeOptions = computed(() => [...new Set([...props.pageSizeOptions, pagination.value.pageSize])].sort((a, b) => a - b))
const pageRange = computed(() => {
  const start = props.meta?.total ? pagination.value.pageIndex * pagination.value.pageSize + 1 : 0
  return { start, end: start ? Math.min(props.meta!.total!, start + props.records.length - 1) : 0 }
})
const sorting = computed(() => {
  const field = fields.value.find(f => (f.sortKey ?? f.key) === String(activeQuery.value.sort))
  return field ? [{ id: field.key, desc: activeQuery.value.order === 'desc' }] : []
})
const columns = computed<(ColumnDef<TRecord> & { meta: ColumnMeta })[]>(() => fields.value.map(field => ({
  id: field.key, header: field.label, meta: { field }, minSize: props.minColumnWidth, sortDescFirst: false,
  accessorFn: record => readDisplayValue(record, displayFieldForRecord(record, field, tableContext.value)),
  enableSorting: field.sortable === true && !props.reorderable,
})))
const refresh = () => props.refresh?.() ?? Promise.resolve()
const updateQuery = (patch: QueryValues) => emit('update:query', { ...activeQuery.value, ...patch })
const setPageSize = (value: unknown) => { const n = Number(value); if (Number.isInteger(n) && n > 0) table.setPageSize(n) }
const columnField = (column: Column<TRecord>) => (column.columnDef.meta as ColumnMeta).field

function rowIdentity(record: TRecord) {
  if (hierarchy.value) return hierarchy.value.keyFor(record)
  if (props.rowKey === undefined) throw new Error('[loom] Table reorderable mode requires rowKey.')
  const value = typeof props.rowKey === 'function' ? props.rowKey(record) : Reflect.get(record, props.rowKey)
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('[loom] Table rowKey must resolve to a string or number.')
  return String(value)
}

watch([orderedRows, () => props.reorderable], ([rows, reorderable]) => {
  if (reorderable && new Set(rows.map(rowIdentity)).size !== rows.length) throw new Error('[loom] Table reorderable rows require unique rowKey values.')
}, { immediate: true })

function reorder({ oldIndex, newIndex }: { oldIndex?: number; newIndex?: number }) {
  if (oldIndex == null || newIndex == null || oldIndex === newIndex) return
  emit('row-reorder', { rows: [...orderedRows.value], oldIndex, newIndex, moved: orderedRows.value[newIndex], query: collectionFilters(activeQuery.value) })
}

const expanded = computed(() => Object.fromEntries((hierarchy.value?.expandedKeys ?? []).map(k => [k, true])))
const table = useVueTable<TRecord>({
  get data() { return tableData.value }, get columns() { return columns.value },
  state: proxyRefs({ sorting, pagination, expanded, columnVisibility, columnSizing }),
  get pageCount() { return props.meta?.totalPage ?? -1 },
  getCoreRowModel: getCoreRowModel(), getExpandedRowModel: getExpandedRowModel(),
  getSubRows: record => (hierarchy.value ? [...hierarchy.value.childrenFor(record)] : undefined),
  autoResetExpanded: false, manualSorting: true, get manualPagination() { return !props.reorderable },
  getRowId: props.rowKey !== undefined || props.tree ? rowIdentity : undefined,
  enableMultiSort: false, enableSortingRemoval: false, enableColumnResizing: true, columnResizeMode: 'onChange',
  onColumnSizingChange: updater => {
    resizeDraft.value = Object.fromEntries(Object.entries(functionalUpdate(updater, columnSizing.value))
      .filter(([k, v]) => fieldKeys.value.includes(k) && Number.isFinite(v)).map(([k, v]) => [k, Math.max(props.minColumnWidth, v)]))
  },
  onSortingChange: updater => {
    const [sort] = functionalUpdate(updater, sorting.value)
    if (!sort) return
    const field = fields.value.find(e => e.key === sort.id)
    updateQuery({ sort: field?.sortKey ?? field?.key ?? sort.id, order: sort.desc ? 'desc' : 'asc', page: 1 })
  },
  onPaginationChange: updater => {
    const next = functionalUpdate(updater, pagination.value)
    if (next.pageSize !== pagination.value.pageSize) updateQuery({ page: 1, pageSize: next.pageSize })
    else if (next.pageIndex >= 0 && (props.meta?.totalPage == null || next.pageIndex < props.meta.totalPage)) updateQuery({ page: next.pageIndex + 1, pageSize: next.pageSize })
  },
  onExpandedChange: updater => {
    const next = functionalUpdate(updater, expanded.value)
    updateExpandedKeys(next === true ? [] : Object.keys(next).filter(k => next[k]))
  },
})

watch(() => table.getState().columnSizingInfo.isResizingColumn, (resizing, previous) => {
  if (resizing !== false || !previous || !resizeDraft.value) return
  const draft = resizeDraft.value
  resizeDraft.value = undefined
  if (props.columnSizing === undefined) preferences.setSizes(draft)
  emit('update:columnSizing', { ...draft })
}, { flush: 'sync' })

type Entry = (RowBindings & { kind: 'record'; key: string }) | { kind: 'footer'; key: string; row: Row<TRecord>; rows: readonly TableFooterRow[] }
const bodyEntries = computed(() => {
  const entries: Entry[] = []
  const footers: Extract<Entry, { kind: 'footer' }>[] = []
  if (props.reorderable) return entries
  for (const [index, row] of table.getRowModel().rows.entries()) {
    while (footers.length && footers[footers.length - 1].row.depth >= row.depth) entries.push(footers.pop()!)
    const tree = hierarchy.value && {
      key: row.id, depth: row.depth, parentKey: row.parentId ?? null,
      hasChildren: row.getCanExpand(), expanded: row.getIsExpanded(), toggleExpanded: () => row.toggleExpanded(),
    }
    entries.push({ kind: 'record', key: `record:${row.id}`, row, index, tree })
    const rows = tree && props.tree?.subtreeFooterRows?.({ record: row.original, index, tree })
    if (rows?.length) footers.push({ kind: 'footer', key: `footer:${row.id}`, row, rows })
  }
  return entries.concat(footers.reverse())
})

const scrollContainer = ref<HTMLElement>()
const tableElement = ref<HTMLTableElement>()
const actionHeader = ref<HTMLTableCellElement>()
const overflow = shallowRef({ pin: true, left: false, right: false })
function updateScrollOverflow() {
  const el = scrollContainer.value
  overflow.value = {
    pin: !el || !actionHeader.value || actionHeader.value.offsetWidth <= el.clientWidth / 2,
    left: !!el && el.scrollLeft > 1,
    right: !!el && el.scrollWidth - el.clientWidth - el.scrollLeft > 1,
  }
}
useResizeObserver([scrollContainer, tableElement, actionHeader], updateScrollOverflow)
const visibleColumns = computed(() => table.getVisibleLeafColumns())
const resolvedFooterRows = computed(() =>
  typeof props.footerRows === 'function'
    ? props.footerRows({ records: props.records, context: props.resultContext }) ?? []
    : props.footerRows ?? []
)
const footerProps = () => ({ columns: visibleColumns.value.map(columnField), prefix: !!slots['row-prefix'], actions: !!slots['row-actions'] })
watch([scrollContainer, tableElement, visibleColumns, tableData, columnSizing], updateScrollOverflow, { flush: 'post' })

function startResize(event: MouseEvent | TouchEvent, header: Header<TRecord, unknown>) {
  if (table.getState().columnSizingInfo.isResizingColumn || ('button' in event ? event.button !== 0 : event.touches.length !== 1)) return
  const handle = event.currentTarget
  if (!(handle instanceof HTMLElement)) return
  const width = columnSizing.value[header.column.id] ?? handle.closest('th')?.getBoundingClientRect().width
  if (width != null) resizeDraft.value = { ...columnSizing.value, [header.column.id]: width }
  header.getResizeHandler(handle.ownerDocument)(event)
}

function resolvedCells(row: Row<TRecord>) {
  return row.getVisibleCells().map(({ column }) => {
    const base = columnField(column)
    const field = displayFieldForRecord(row.original, base, tableContext.value)
    const value = formatDisplayValue(readDisplayValue(row.original, field), field)
    const label = typeof value === 'string' || typeof value === 'number' ? String(value) : undefined
    const slot = `cell:${field.key}`
    const width = columnSizing.value[column.id]
    return {
      field, value, label, slot, treeColumn: field.key === hierarchy.value?.treeColumn,
      style: { maxWidth: width == null ? undefined : `${width}px`, marginInline: base.align === 'center' ? 'auto' : base.align === 'end' ? 'auto 0' : undefined },
      title: field.renderer || slots[slot] ? undefined : label,
    }
  })
}
</script>

<template>
  <div class="is-table flex flex-col gap-3 text-sm text-on-surface" :class="{ 'is-tree-table': Boolean(hierarchy) }">
    <DefineRow v-slot="{ row, index, tree }">
      <tr :ref="tree ? el => registerRow(el, tree.key, false) : undefined" :data-tree-key="tree?.key" class="group transition-none hover:bg-primary/8 focus-within:bg-primary/10 active:bg-primary/10" @click="emit('row-click', row.original, index)">
        <td v-if="$slots['row-prefix']" class="w-px whitespace-nowrap pl-3 py-2" :class="props.reorderable ? 'pr-3' : 'pr-0'" style="width: 1%" @click.stop><slot name="row-prefix" v-bind="{ record: row.original, index, tree }" /></td>
        <td v-for="cell in resolvedCells(row)" :key="cell.field.key" :style="{ textAlign: cell.field.align }" :class="[cell.field.class, tree && cell.treeColumn ? 'whitespace-normal' : 'whitespace-nowrap']" class="px-4 py-3.5 text-on-surface">
          <div :class="tree && cell.treeColumn ? 'is-tree-table-cell flex min-w-0 items-center gap-2' : undefined" :style="tree && cell.treeColumn ? { '--loom-tree-depth': tree.depth } : undefined">
            <template v-if="tree && cell.treeColumn">
              <IconButton v-if="tree.hasChildren" variant="standard" type="button" class="is-tree-table-disclosure h-8 w-8 min-w-8 shrink-0 aspect-square p-1" :ariaLabel="`${tree.expanded ? uiDefaults.collapseLabel : uiDefaults.expandLabel} ${cell.label ?? 'row'}`" v-bind="{ 'aria-expanded': String(tree.expanded) }" @click.stop="tree.toggleExpanded()">
                <Icon :name="tree.expanded ? 'arrow-down-s' : 'arrow-right-s'" size="base" />
              </IconButton>
              <span v-else aria-hidden="true" class="is-tree-table-disclosure-spacer inline-block h-8 w-8 shrink-0" />
            </template>
            <div class="is-table-cell-value" :class="{ 'is-table-cell-value--rich': cell.field.renderer, 'is-tree-table-label min-w-0 flex-1': tree && cell.treeColumn }" :style="cell.style" :title="cell.title">
              <slot v-if="$slots[cell.slot]" :name="cell.slot" :value="cell.value" :field="cell.field" v-bind="{ record: row.original, index, tree }" />
              <DisplayValue v-else :value="cell.value" :record="row.original" :field="cell.field" :index="index" />
            </div>
          </div>
        </td>
        <td v-if="$slots['row-actions']" :class="overflow.pin ? 'sticky right-0 z-10' : 'relative'" class="is-table-row-action w-px whitespace-nowrap px-3 py-2 text-right transition-none before:pointer-events-none before:absolute before:inset-y-0 before:content-[''] [&>*]:relative [&>*]:z-[1]" @click.stop>
          <slot name="row-actions" v-bind="{ record: row.original, index, tree }" />
        </td>
      </tr>
    </DefineRow>
    <div v-if="props.loading || props.empty || (props.error && !props.records.length)" class="flex min-h-40 items-center justify-center rounded-xl px-6 py-10" :class="{ 'bg-surface-container text-on-surface-variant': props.loading }">
      <slot v-if="props.loading" name="loading"><LoadingState class="min-h-0" /></slot>
      <slot v-else-if="props.error" name="error" :error="props.error"><p role="alert">{{ props.error.message }}</p></slot>
      <slot v-else name="empty"><p>No data</p></slot>
    </div>
    <template v-else>
      <div v-if="props.error" class="rounded-xl bg-error-container px-4 py-3 text-on-error-container"><slot name="error" :error="props.error"><p role="alert">{{ props.error.message }}</p></slot></div>
      <slot v-if="$slots.collection" name="collection" v-bind="{ records: props.records, meta: props.meta, context: props.resultContext, loading: false, error: props.error, empty: false, query: props.query, refresh, updateQuery: props.updateQuery ?? updateQuery }" />
      <div v-else ref="scrollContainer" class="is-table-scroll overflow-x-auto rounded-xl" v-bind="{ 'data-overflow-x': overflow.left || overflow.right ? 'true' : undefined }" :class="{ 'is-table-scroll--left': overflow.left, 'is-table-scroll--right': overflow.right }" @scroll="updateScrollOverflow">
        <table ref="tableElement" :class="{ 'is-table-compact': props.density === 'compact' }" class="w-full border-collapse table-auto" :style="{ minWidth: `${table.getTotalSize() + ($slots['row-actions'] ? 64 : 0)}px`, '--loom-table-cell-max-width': `${props.maxColumnWidth}px` }">
          <colgroup>
            <col v-if="$slots['row-prefix']" style="width: 1%" />
            <col v-for="column in visibleColumns" :key="column.id" :style="columnSizing[column.id] == null ? undefined : { width: `${column.getSize()}px` }" />
            <col v-if="$slots['row-actions']" style="width: 1%" />
          </colgroup>
          <thead class="bg-surface-container-high text-on-surface-variant">
            <tr>
              <th v-if="$slots['row-prefix']" scope="col" class="w-px whitespace-nowrap border-b border-outline-variant bg-surface-container-high px-3 py-2" style="width: 1%" />
              <th v-for="header in table.getFlatHeaders()" :key="header.id" scope="col" :style="{ textAlign: columnField(header.column).align }" :class="columnField(header.column).headerClass" class="relative whitespace-nowrap text-start border-b border-outline-variant px-4 py-2 text-xs font-semibold">
                <component :is="header.column.getCanSort() ? 'button' : 'span'" v-bind="header.column.getCanSort() ? { type: 'button', class: 'm3-state-layer m3-focus-ring -mx-1 inline-flex rounded-md px-1 font-semibold', onClick: () => header.column.toggleSorting() } : {}">{{ header.column.columnDef.header }}</component>
                <button v-if="header.column.getCanResize()" type="button" class="absolute inset-y-0 right-0 w-3 touch-none cursor-col-resize opacity-0 hover:opacity-100 focus-visible:opacity-100" aria-label="Resize column" role="separator" aria-orientation="vertical" :class="{ 'opacity-100': header.column.getIsResizing() }" @mousedown.prevent="startResize($event, header)" @touchstart.prevent="startResize($event, header)" />
              </th>
              <th v-if="$slots['row-actions']" ref="actionHeader" scope="col" :class="{ 'sticky right-0 z-10': overflow.pin }" class="w-px whitespace-nowrap border-b border-outline-variant bg-surface-container-high px-4 py-2 text-right text-xs font-semibold" />
            </tr>
          </thead>
          <Draggable v-if="props.reorderable" v-model="orderedRows" tag="tbody" :item-key="rowIdentity" class="divide-y divide-outline/[12%]" @end="reorder">
            <template #item="{ element: record, index }"><RenderRow :row="table.getRow(rowIdentity(record))" :index="index" /></template>
          </Draggable>
          <tbody v-else class="divide-y divide-outline/[12%]">
            <template v-for="entry in bodyEntries" :key="entry.key">
              <RenderRow v-if="entry.kind === 'record'" :row="entry.row" :index="entry.index" :tree="entry.tree" />
              <TableFooterRows v-else v-bind="footerProps()" :rows="entry.rows" :tree-column="hierarchy?.treeColumn" :tree-depth="entry.row.depth" :row-mounted="el => registerRow(el, entry.row.id, true)" />
            </template>
          </tbody>
          <tfoot v-if="resolvedFooterRows.length"><TableFooterRows v-bind="footerProps()" :rows="resolvedFooterRows" /></tfoot>
        </table>
      </div>
      <nav v-if="showPagination" class="flex flex-wrap items-center justify-between gap-3 px-1 pt-1" aria-label="Pagination">
        <div class="flex items-center gap-1">
          <IconButton variant="standard" ariaLabel="Previous page" :disabled="!table.getCanPreviousPage()" @click="table.previousPage()"><Icon name="arrow-left-s" /></IconButton>
          <span class="min-w-8 rounded-md text-center text-xs font-medium tabular-nums text-muted">{{ pagination.pageIndex + 1 }} / {{ props.meta?.totalPage }}</span>
          <IconButton variant="standard" ariaLabel="Next page" :disabled="!table.getCanNextPage()" @click="table.nextPage()"><Icon name="arrow-right-s" /></IconButton>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <slot name="pagination-summary" :start="pageRange.start" :end="pageRange.end" :total="props.meta?.total" :query="activeQuery">
            <span v-if="props.meta?.total != null" class="text-xs text-on-surface-variant">Showing data {{ pageRange.start }}–{{ pageRange.end }} out of {{ props.meta.total }}</span>
          </slot>
          <slot name="page-size-control" :options="pageSizeOptions" :page-size="pagination.pageSize" :set-page-size="setPageSize">
            <Select :model-value="String(pagination.pageSize)" @update:model-value="setPageSize">
              <SelectTrigger variant="filled" v-bind="{ 'aria-label': 'Rows per page' }" />
              <SelectContent align="start" :side-offset="4" class="min-w-[max(var(--m3-trigger-width),6rem)]">
                <SelectItem v-for="option in pageSizeOptions" :key="option" :value="String(option)">{{ option }}</SelectItem>
              </SelectContent>
            </Select>
          </slot>
        </div>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.is-table-scroll { box-shadow: var(--loom-left-shadow, inset 0 0 transparent), var(--loom-right-shadow, inset 0 0 transparent); }
.is-table-scroll--left { --loom-left-shadow: inset 12px 0 10px -10px color-mix(in srgb, var(--md-sys-color-shadow) 16%, transparent); }
.is-table-scroll--right { --loom-right-shadow: inset -12px 0 10px -10px color-mix(in srgb, var(--md-sys-color-shadow) 16%, transparent); --loom-actions-overhang: 2.5rem; }
.is-table-cell-value { max-width: var(--loom-table-cell-max-width, 360px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.is-table-cell-value--rich { overflow-wrap: anywhere; white-space: normal; }
.is-tree-table-cell { padding-inline-start: calc(var(--loom-tree-indent, 1rem) * var(--loom-tree-depth, 0)); }
.is-tree-table-label { overflow-wrap: anywhere; }
.is-table-row-action { --is-table-row-surface: var(--md-sys-color-surface-container); --is-table-row-layer: transparent; }
.is-table-row-action.sticky::before { left: calc(-1 * var(--loom-actions-overhang, 0px)); width: calc(100% + var(--loom-actions-overhang, 0px)); background-image: linear-gradient(to left, var(--is-table-row-layer) 0%, var(--is-table-row-layer) 80%, transparent 100%), linear-gradient(to left, var(--is-table-row-surface) 0%, var(--is-table-row-surface) 80%, transparent 100%); z-index: 0; }
.group:hover .is-table-row-action { --is-table-row-layer: color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent); }
.group:is(:focus-within, :active) .is-table-row-action { --is-table-row-layer: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent); }
@media (pointer: fine) {
  table.is-table-compact :deep(> :is(thead, tbody, tfoot) > tr > :is(th, td)) { padding: 6px 12px; }
  .is-table-scroll--right > table.is-table-compact { --loom-actions-overhang: 0.5rem; }
}
</style>
