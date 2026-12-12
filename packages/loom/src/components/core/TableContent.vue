<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, defineAsyncComponent, getCurrentScope, h, ref, shallowRef, watch, type FunctionalComponent, type PropType } from 'vue'
import { functionalUpdate, getCoreRowModel, getExpandedRowModel, useVueTable, type Column, type ColumnDef, type ColumnSizingInfoState, type ColumnSizingState, type Header, type Row, type VisibilityState } from '@tanstack/vue-table'
import type { QueryValues } from '../../query/contracts'
import type { TreeTableEvents, TreePresentationOptions, TableContentProps, TableFooterRow, TreeRowScope } from './contracts'
import { createSchemaRuntime, schemaOutputKeys, schemaSortValues } from '../../schemas/schemaRuntime'
import { displayFieldForRecord, formatDisplayValue, readDisplayValue, resolveDisplayFields, type ResolvedDisplayField } from '../../display/resolveDisplay'
import DisplayValue from '../../display/DisplayValue.vue'

import { useDisplayFormatters } from '../../display/formatters'
import { IconButton, Select, SelectContent, SelectItem, SelectTrigger } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import { useTablePreferences } from './useTablePreferences'
import { createReusableTemplate, useResizeObserver } from '@vueuse/core'
import { buildTreeTableIndex, useTreeTableState } from './useTreeTableState'
import { useTreeCollapseFocus } from './useTreeCollapseFocus'
import TableFooterRows from './TableFooterRows.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

const Draggable = defineAsyncComponent(() => import('vuedraggable'))

type TableContentRendererProps<TRecord extends object, TQuery extends object, TContext extends object> = TableContentProps<TRecord, TQuery, TContext> & {
  tree?: TreePresentationOptions<TRecord>
}

const props = withDefaults(defineProps<TableContentRendererProps<TRecord, TQuery, TContext>>(), {
  pagination: 'always',
  pageSizeOptions: () => [10, 25, 50, 100],
  defaultPageSize: 10,
  minColumnWidth: 96,
  maxColumnWidth: 360,
})

const emit = defineEmits<TreeTableEvents<TRecord>>()
const slots = defineSlots<{ [name: string]: unknown }>()

const formatters = useDisplayFormatters()
const treeIndex = computed(() => props.tree && buildTreeTableIndex(props.records, props.tree.rowKey, props.tree.children))
const state = useTreeTableState({
  get defaultExpandedKeys() { return props.tree?.defaultExpandedKeys },
  get expandedKeys() { return props.tree?.expandedKeys },
}, () => treeIndex.value?.branchKeys ?? [])
const hierarchy = computed(() => {
  const index = treeIndex.value
  if (!index || !props.tree) return
  return { children: index.childrenFor, keyFor: index.keyFor, parentKeys: index.parentKeys, treeColumn: props.tree.treeColumn, expandedKeys: state.expandedKeys.value }
})
function updateExpandedKeys(keys: readonly string[]) {
  if (props.tree) emit('update:expandedKeys', state.setExpandedKeys(keys))
}
defineExpose({
  expandAll: () => updateExpandedKeys([...state.expandedKeys.value, ...treeIndex.value?.branchKeys ?? []]),
  collapseAll: () => updateExpandedKeys([]),
  reveal: (keys: readonly string[]) => updateExpandedKeys([...state.expandedKeys.value, ...keys.flatMap(key => treeIndex.value?.ancestorsFor(key) ?? [])]),
})

const uiDefaults = useFrameworkUiDefaults()
type RowBindings = { row: Row<TRecord>; index: number; tree?: TreeRowScope<TRecord>['tree'] }
const [DefineRow, ReuseRow] = createReusableTemplate<RowBindings>({
  props: {
    row: Object as PropType<Row<TRecord>>,
    index: Number,
    tree: Object as PropType<RowBindings['tree']>,
  },
})
const RenderRow: FunctionalComponent<RowBindings> = (props, { attrs }) => h(ReuseRow, { ...attrs, ...props })
RenderRow.props = ['row', 'index', 'tree']
RenderRow.inheritAttrs = false
const tableContext = computed(() => (props.context ?? {}) as TContext)
const activeQuery = computed(() => props.query as unknown as QueryValues)

const fields = computed(() => resolveDisplayFields({
  surface: 'table', formatters, entries: props.columns, labels: props.labels, context: tableContext.value,
  recordKeys: props.schema && schemaOutputKeys(props.schema),
  queryKeys: props.querySchema && createSchemaRuntime(props.querySchema).inputKeys,
  querySortKeys: props.querySchema && schemaSortValues(props.querySchema),
}))
const fieldKeys = computed(() => fields.value.map((field) => field.key))
const preferences = useTablePreferences(() => props.namespace, fieldKeys, () => props.minColumnWidth, {
  visibility: () => props.visibleColumns === undefined,
  sizing: () => props.columnSizing === undefined,
})
const columnVisibility = computed<VisibilityState>(() => {
  const visible = new Set(props.visibleColumns ?? preferences.visibleKeys.value)
  if (hierarchy.value) visible.add(hierarchy.value.treeColumn)
  return Object.fromEntries(fieldKeys.value.map((key) => [key, visible.has(key)]))
})

const scope = getCurrentScope()
const resizeDraft = shallowRef<ColumnSizingState>()
const columnSizing = computed(() => resizeDraft.value ?? props.columnSizing ?? preferences.sizes.value)
const columnSizingInfo = shallowRef<ColumnSizingInfoState>({
  startOffset: null, startSize: null, deltaOffset: null, deltaPercentage: null,
  isResizingColumn: false, columnSizingStart: [],
})
const effectiveQuery = computed<QueryValues>(() => {
  if (!props.reorderable) return activeQuery.value
  const { page: _page, pageSize: _pageSize, sort: _sort, order: _order, ...filters } = activeQuery.value
  return filters
})

const orderedRows = shallowRef<TRecord[]>([])
watch(() => props.records, records => { orderedRows.value = [...records] }, { immediate: true })
const tableData = computed(() => props.reorderable ? orderedRows.value : props.records)
const totalPage = computed(() => props.meta?.totalPage)
const showPagination = computed(() => !props.reorderable && totalPage.value != null
  && props.pagination !== false && (props.pagination === 'always' || totalPage.value > 1))
const pageSizeOptions = computed(() => [...new Set([...props.pageSizeOptions, pagination.value.pageSize])].sort((a, b) => a - b))
const pageStart = computed(() => props.meta?.total ? pagination.value.pageIndex * pagination.value.pageSize + 1 : 0)
const pageEnd = computed(() => pageStart.value ? Math.min(props.meta!.total!, pageStart.value + props.records.length - 1) : 0)
const sorting = computed(() => {
  const { sort, order } = activeQuery.value
  const field = fields.value.find(field => (field.sortKey ?? field.key) === String(sort))
  return field ? [{ id: field.key, desc: order === 'desc' }] : []
})
const pagination = computed(() => ({
  pageIndex: Math.max(0, Number(activeQuery.value.page ?? 1) - 1),
  pageSize: Number(activeQuery.value.pageSize ?? props.defaultPageSize),
}))
type ColumnMeta = { field: ResolvedDisplayField<TRecord, TContext> }
const columns = computed<(ColumnDef<TRecord> & { meta: ColumnMeta })[]>(() =>
  fields.value.map((field) => ({
    id: field.key,
    header: field.label,
    meta: { field },
    accessorFn: (record) => readDisplayValue(record, displayFieldForRecord(record, field, tableContext.value)),
    enableHiding: field.key !== hierarchy.value?.treeColumn,
    minSize: props.minColumnWidth,
    enableSorting: field.sortable === true && !props.reorderable,
    sortDescFirst: false,
  }))
)

function updateQuery(patch: QueryValues) {
  emit('update:query', { ...activeQuery.value, ...patch })
}

const refresh = () => props.refresh?.() ?? Promise.resolve()

function setPageSize(value: unknown) {
  const pageSize = Number(value)
  if (!Number.isInteger(pageSize) || pageSize <= 0) return
  table.setPageSize(pageSize)
}

function normalizeColumnSizing(next: ColumnSizingState) {
  return Object.fromEntries(Object.entries(next)
    .filter(([key, value]) => fieldKeys.value.includes(key) && Number.isFinite(value))
    .map(([key, value]) => [key, Math.max(props.minColumnWidth, value)]))
}
function rowIdentity(record: TRecord) {
  if (hierarchy.value) return hierarchy.value.keyFor(record)
  const { rowKey } = props
  if (rowKey === undefined) throw new Error('[loom] Table reorderable mode requires rowKey.')
  const value = typeof rowKey === 'function' ? rowKey(record) : Reflect.get(record, rowKey)
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('[loom] Table rowKey must resolve to a string or number.')
  return String(value)
}

watch([orderedRows, () => props.reorderable], ([rows, reorderable]) => {
  if (reorderable && new Set(rows.map(rowIdentity)).size !== rows.length) {
    throw new Error('[loom] Table reorderable rows require unique rowKey values.')
  }
}, { immediate: true })

function reorder(event: { oldIndex?: number; newIndex?: number }) {
  if (event.oldIndex == null || event.newIndex == null || event.oldIndex === event.newIndex) return
  emit('row-reorder', { rows: [...orderedRows.value], oldIndex: event.oldIndex, newIndex: event.newIndex, moved: orderedRows.value[event.newIndex], query: effectiveQuery.value })
}

const expanded = computed(() => Object.fromEntries((hierarchy.value?.expandedKeys ?? []).map((key) => [key, true])))
const table = useVueTable<TRecord>({
  get data() { return tableData.value },
  get columns() { return columns.value },
  state: {
    get sorting() { return sorting.value },
    get pagination() { return pagination.value },
    get expanded() { return expanded.value },
    get columnVisibility() { return columnVisibility.value },
    get columnSizing() { return columnSizing.value },
    get columnSizingInfo() { return columnSizingInfo.value },
  },
  get pageCount() { return totalPage.value ?? -1 },
  getCoreRowModel: getCoreRowModel(),
  getExpandedRowModel: getExpandedRowModel(),
  getSubRows: (record) => (hierarchy.value ? [...hierarchy.value.children(record)] : undefined),
  autoResetExpanded: false,
  manualSorting: true,
  get manualPagination() { return !props.reorderable },
  getRowId: props.rowKey !== undefined || props.tree ? (record) => rowIdentity(record) : undefined,
  enableMultiSort: false,
  enableSortingRemoval: false,
  enableColumnResizing: true,
  columnResizeMode: 'onChange',
  onColumnSizingChange: updater => {
    resizeDraft.value = normalizeColumnSizing(functionalUpdate(updater, columnSizing.value))
  },
  onColumnSizingInfoChange: updater => {
    const previous = columnSizingInfo.value
    const next = functionalUpdate(updater, previous)
    columnSizingInfo.value = next
    if (!previous.isResizingColumn || next.isResizingColumn !== false) return
    const draft = resizeDraft.value
    resizeDraft.value = undefined
    if (!draft || !scope?.active) return
    if (props.columnSizing === undefined) preferences.setSizes(draft)
    emit('update:columnSizing', { ...draft })
  },
  onSortingChange: (updater) => {
    const [sort] = functionalUpdate(updater, sorting.value)
    if (!sort) return
    const field = fields.value.find((entry) => entry.key === sort.id)
    updateQuery({ sort: field?.sortKey ?? field?.key ?? sort.id, order: sort.desc ? 'desc' : 'asc', page: 1 })
  },
  onPaginationChange: (updater) => {
    const next = functionalUpdate(updater, pagination.value)
    if (next.pageSize !== pagination.value.pageSize) updateQuery({ page: 1, pageSize: next.pageSize })
    else if (next.pageIndex >= 0 && (totalPage.value == null || next.pageIndex < totalPage.value)) updateQuery({ page: next.pageIndex + 1, pageSize: next.pageSize })
  },
  onExpandedChange: (updater) => {
    const next = functionalUpdate(updater, expanded.value)
    updateExpandedKeys(next === true ? [] : Object.keys(next).filter((key) => next[key]))
  },
})

type RecordEntry = RowBindings & { kind: 'record'; key: string }
type FooterEntry = { kind: 'footer'; key: string; row: Row<TRecord>; rows: readonly TableFooterRow[] }

const bodyEntries = computed(() => {
  const entries: (RecordEntry | FooterEntry)[] = []
  const footers: FooterEntry[] = []
  if (props.reorderable) return entries
  for (const [index, row] of table.getRowModel().rows.entries()) {
    while (footers.length && footers[footers.length - 1].row.depth >= row.depth) entries.push(footers.pop()!)
    const tree = hierarchy.value && {
      key: row.id, depth: row.depth, parentKey: row.parentId ?? null, hasChildren: row.getCanExpand(),
      expanded: row.getIsExpanded(), toggleExpanded: () => row.toggleExpanded(),
    }
    entries.push({ kind: 'record', key: `record:${row.id}`, row, index, tree })
    const rows = tree && props.tree?.subtreeFooterRows?.({ record: row.original, index, tree })
    if (rows?.length) footers.push({ kind: 'footer', key: `footer:${row.id}`, row, rows })
  }
  return entries.concat(footers.reverse())
})

const registerTreeRow = useTreeCollapseFocus(() => hierarchy.value)
const scrollContainer = ref<HTMLElement>()
const tableElement = ref<HTMLTableElement>()
const actionHeaders = ref<HTMLTableCellElement[]>([])
const pinActions = ref(true)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
function updateScrollOverflow() {
  const element = scrollContainer.value
  const actions = actionHeaders.value[0]
  pinActions.value = !element || !actions || actions.offsetWidth <= element.clientWidth / 2
  canScrollLeft.value = !!element && element.scrollLeft > 1
  canScrollRight.value = !!element && element.scrollWidth - element.clientWidth - element.scrollLeft > 1
}
useResizeObserver(() => [scrollContainer.value, tableElement.value, ...actionHeaders.value], updateScrollOverflow)
const visibleColumns = computed(() => table.getVisibleLeafColumns())
const footer = () => ({
  columns: visibleColumns.value.map(columnField), prefix: !!slots['row-prefix'], actions: !!slots['row-actions'],
})
const tableMinimumWidth = computed(() => table.getTotalSize() + (slots['row-actions'] ? 64 : 0))
watch([scrollContainer, tableElement, visibleColumns, tableData, columnSizing], updateScrollOverflow, { flush: 'post' })

function columnField(column: Column<TRecord>) {
  return (column.columnDef.meta as ColumnMeta).field
}

function startResize(event: MouseEvent | TouchEvent, header: Header<TRecord, unknown>) {
  if (columnSizingInfo.value.isResizingColumn) return
  if ('button' in event ? event.button !== 0 : event.touches.length !== 1) return
  const handle = event.currentTarget
  if (!(handle instanceof HTMLElement)) return
  const column = header.column
  const width = columnSizing.value[column.id] ?? handle.closest('th')?.getBoundingClientRect().width
  if (width != null) resizeDraft.value = { ...columnSizing.value, [column.id]: width }
  header.getResizeHandler(handle.ownerDocument)(event)
}

function resolvedCells(row: Row<TRecord>) {
  return row.getVisibleCells().map(({ column }) => {
    const base = columnField(column)
    const field = displayFieldForRecord(row.original, base, tableContext.value)
    const value = formatDisplayValue(readDisplayValue(row.original, field), field)
    const label = typeof value === 'string' || typeof value === 'number' ? String(value) : undefined
    const slot = `cell:${field.key}`
    const hasSlot = Boolean(slots[slot])
    const width = columnSizing.value[column.id]
    return {
      field, value, label, slot, treeColumn: field.key === hierarchy.value?.treeColumn,
      style: {
        maxWidth: width == null ? undefined : `${width}px`,
        marginInline: base.align === 'center' ? 'auto' : base.align === 'end' ? 'auto 0' : undefined,
      },
      title: field.renderer || hasSlot ? undefined : label,
    }
  })
}
</script>

<template>
  <div class="is-table flex flex-col gap-3 text-sm text-on-surface" :class="{ 'is-tree-table': Boolean(hierarchy) }">
    <DefineRow v-slot="{ row, index, tree }">
      <tr :ref="tree ? (element) => registerTreeRow(element, tree.key, false) : undefined" :data-tree-key="tree?.key"
        class="group transition-none hover:bg-primary/8 focus-within:bg-primary/10 active:bg-primary/10" @click="emit('row-click', row.original, index)">
        <td v-if="$slots['row-prefix']" class="w-px whitespace-nowrap pl-3 py-2" :class="props.reorderable ? 'pr-3' : 'pr-0'" style="width: 1%" @click.stop>
          <slot name="row-prefix" v-bind="{ record: row.original, index, tree }" />
        </td>
        <td v-for="cell in resolvedCells(row)" :key="cell.field.key"
          :style="{ textAlign: cell.field.align }" :class="[cell.field.class, tree && cell.treeColumn ? 'whitespace-normal' : 'whitespace-nowrap']"
          class="px-4 py-3.5 text-on-surface">
          <div :class="tree && cell.treeColumn ? 'is-tree-table-cell flex min-w-0 gap-2' : undefined" :style="tree && cell.treeColumn ? { '--loom-tree-depth': tree.depth } : undefined">
            <template v-if="tree && cell.treeColumn">
              <IconButton v-if="tree.hasChildren" variant="standard"
                type="button" class="is-tree-table-disclosure h-8 w-8 min-w-8 shrink-0 aspect-square p-1"
                :ariaLabel="`${tree.expanded ? uiDefaults.collapseLabel : uiDefaults.expandLabel} ${cell.label ?? 'row'}`" v-bind="{ 'aria-expanded': String(tree.expanded) }"
                @click.stop="tree.toggleExpanded()">
                <Icon :name="tree.expanded ? 'arrow-down-s' : 'arrow-right-s'" size="base" />
              </IconButton>
              <span v-else aria-hidden="true" class="is-tree-table-disclosure-spacer inline-block h-8 w-8 shrink-0" />
            </template>
            <div class="is-table-cell-value" :class="{ 'is-table-cell-value--rich': cell.field.renderer, 'is-tree-table-label min-w-0 flex-1': tree && cell.treeColumn }"
              :style="cell.style" :title="cell.title">
              <slot v-if="$slots[cell.slot]" :name="cell.slot" :value="cell.value" :field="cell.field" v-bind="{ record: row.original, index, tree }" />
              <DisplayValue v-else :value="cell.value" :record="row.original" :field="cell.field" :index="index" />
            </div>
          </div>
        </td>
        <td v-if="$slots['row-actions']" :class="pinActions ? 'sticky right-0 z-10' : 'relative'" class="is-table-row-action w-px whitespace-nowrap px-3 py-2 text-right transition-none before:pointer-events-none before:absolute before:inset-y-0 before:content-['']"
          @click.stop>
          <slot name="row-actions" v-bind="{ record: row.original, index, tree }" />
        </td>
      </tr>
    </DefineRow>
    <div v-if="props.loading || props.empty || (props.error && !props.records.length)"
      class="flex min-h-40 items-center justify-center rounded-xl px-6 py-10"
      :class="{ 'bg-surface-container text-on-surface-variant': props.loading }">
      <slot v-if="props.loading" name="loading"><LoadingState class="min-h-0" /></slot>
      <slot v-else-if="props.error" name="error" :error="props.error"><p role="alert">{{ props.error.message }}</p></slot>
      <slot v-else name="empty"><p>No data</p></slot>
    </div>
    <template v-else>
      <div v-if="props.error" class="rounded-xl bg-error-container px-4 py-3 text-on-error-container"><slot name="error" :error="props.error"><p role="alert">{{ props.error.message }}</p></slot></div>
      <slot v-if="$slots.collection" name="collection" v-bind="{
        records: props.records, meta: props.meta, context: props.resultContext, loading: false, error: props.error,
        empty: false, query: props.query, refresh, updateQuery: props.updateQuery ?? updateQuery,
      }" />
      <div v-else ref="scrollContainer"
        class="is-table-scroll overflow-x-auto rounded-xl" v-bind="{ 'data-overflow-x': canScrollLeft || canScrollRight ? 'true' : undefined }"
        :class="{ 'is-table-scroll--left': canScrollLeft, 'is-table-scroll--right': canScrollRight }" @scroll="updateScrollOverflow">
        <table ref="tableElement" :class="{ 'is-table-compact': props.density === 'compact' }"
          class="w-full border-collapse table-auto" :style="{ minWidth: `${tableMinimumWidth}px`, '--loom-table-cell-max-width': `${props.maxColumnWidth}px` }">
          <colgroup>
            <col v-if="$slots['row-prefix']" style="width: 1%" />
            <col v-for="column in visibleColumns" :key="column.id" :style="columnSizing[column.id] == null ? undefined : { width: `${column.getSize()}px` }" />
            <col v-if="$slots['row-actions']" style="width: 1%" />
          </colgroup>
          <thead class="bg-surface-container-high text-on-surface-variant">
            <tr v-for="group in table.getHeaderGroups()" :key="group.id">
              <th v-if="$slots['row-prefix']" scope="col" class="w-px whitespace-nowrap border-b border-outline-variant bg-surface-container-high px-3 py-2" style="width: 1%" />
              <th v-for="header in group.headers" :key="header.id"
                scope="col" :style="{ textAlign: columnField(header.column).align }"
                :class="columnField(header.column).headerClass" class="relative whitespace-nowrap text-start border-b border-outline-variant px-4 py-2 text-xs font-semibold">
                <component :is="header.column.getCanSort() ? 'button' : 'span'"
                  v-bind="header.column.getCanSort() ? { type: 'button', class: 'm3-state-layer -mx-2 inline-flex rounded-md px-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary', onClick: () => header.column.toggleSorting() } : {}">
                  {{ header.column.columnDef.header }}
                </component>
                <button type="button" v-if="header.column.getCanResize()"
                  class="absolute inset-y-0 right-0 w-3 touch-none cursor-col-resize opacity-0 hover:opacity-100 focus-visible:opacity-100" aria-label="Resize column"
                  role="separator" aria-orientation="vertical"
                  :class="{ 'opacity-100': header.column.getIsResizing() }" @mousedown.prevent="startResize($event, header)"
                  @touchstart.prevent="startResize($event, header)" />
              </th>
              <th v-if="$slots['row-actions']" scope="col"
                ref="actionHeaders" :class="{ 'sticky right-0 z-10': pinActions }"
                class="w-px whitespace-nowrap border-b border-outline-variant bg-surface-container-high px-4 py-2 text-right text-xs font-semibold" />
            </tr>
          </thead>
          <Draggable v-if="props.reorderable" v-model="orderedRows" tag="tbody" :item-key="rowIdentity" class="divide-y divide-outline/[12%]" @end="reorder">
            <template #item="{ element: record, index }">
              <RenderRow :row="table.getRow(rowIdentity(record))" :index="index" />
            </template>
          </Draggable>
          <tbody v-else class="divide-y divide-outline/[12%]">
            <template v-for="entry in bodyEntries" :key="entry.key">
              <RenderRow v-if="entry.kind === 'record'" :row="entry.row" :index="entry.index" :tree="entry.tree" />
              <TableFooterRows v-else v-bind="footer()" :rows="entry.rows" :row-mounted="element => registerTreeRow(element, entry.row.id, true)" />
            </template>
          </tbody>
          <tfoot v-if="props.footerRows?.length">
            <TableFooterRows v-bind="footer()" :rows="props.footerRows" />
          </tfoot>
        </table>
      </div>

      <nav v-if="showPagination" class="flex flex-wrap items-center justify-between gap-3 px-1 pt-1" aria-label="Pagination">
        <div class="flex items-center gap-1">
          <IconButton variant="standard" ariaLabel="Previous page" :disabled="!table.getCanPreviousPage()" @click="table.previousPage()"><Icon name="arrow-left-s" /></IconButton>
          <span class="min-w-8 rounded-md text-center text-xs font-medium tabular-nums text-muted"> {{ pagination.pageIndex + 1 }} / {{ totalPage }} </span>
          <IconButton variant="standard" ariaLabel="Next page" :disabled="!table.getCanNextPage()" @click="table.nextPage()"><Icon name="arrow-right-s" /></IconButton>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <slot name="pagination-summary" :start="pageStart" :end="pageEnd" :total="props.meta?.total" :query="activeQuery">
            <span v-if="props.meta?.total != null" class="text-xs text-on-surface-variant">Showing data {{ pageStart }}–{{ pageEnd }} out of {{ props.meta.total }}</span>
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
.is-table-scroll {
  box-shadow: var(--loom-left-shadow, inset 0 0 transparent), var(--loom-right-shadow, inset 0 0 transparent);
}
.is-table-scroll--left { --loom-left-shadow: inset 12px 0 10px -10px color-mix(in srgb, var(--md-sys-color-shadow) 16%, transparent); }
.is-table-scroll--right { --loom-right-shadow: inset -12px 0 10px -10px color-mix(in srgb, var(--md-sys-color-shadow) 16%, transparent); }

.is-table-cell-value {
  max-width: var(--loom-table-cell-max-width, 360px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-table-cell-value--rich {
  overflow-wrap: anywhere;
  white-space: normal;
}

.is-tree-table-cell {
  align-items: center;
  padding-inline-start: calc(var(--loom-tree-indent, 1rem) * var(--loom-tree-depth, 0));
}

.is-tree-table-label {
  overflow-wrap: anywhere;
}

.is-table-row-action {
  --is-table-row-surface: var(--md-sys-color-surface-container);
  --is-table-row-layer: transparent;
}

.is-table-scroll--right {
  --loom-actions-overhang: 2.5rem;
}

.is-table-row-action.sticky::before {
  left: calc(-1 * var(--loom-actions-overhang, 0px));
  width: calc(100% + var(--loom-actions-overhang, 0px));
  background-image:
    linear-gradient(to left, var(--is-table-row-layer) 0%, var(--is-table-row-layer) 80%, transparent 100%),
    linear-gradient(to left, var(--is-table-row-surface) 0%, var(--is-table-row-surface) 80%, transparent 100%);
  z-index: 0;
}

.is-table-row-action > * {
  position: relative;
  z-index: 1;
}

.group:hover .is-table-row-action {
  --is-table-row-layer: color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent);
}

.group:is(:focus-within, :active) .is-table-row-action {
  --is-table-row-layer: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

@media (pointer: fine) {
  table.is-table-compact :deep(> :is(thead, tbody, tfoot) > tr > :is(th, td)) {
    padding: 6px 12px;
  }

  .is-table-scroll--right > table.is-table-compact { --loom-actions-overhang: 0.5rem; }
}
</style>
