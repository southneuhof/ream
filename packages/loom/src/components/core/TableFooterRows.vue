<script setup lang="ts">
import type { TableFooterCell, TableFooterRow } from './contracts'

type Column = { key: string; align?: TableFooterCell['align']; class?: string }
const props = defineProps<{
  rows: readonly TableFooterRow[]
  columns: readonly Column[]
  prefix: boolean
  actions: boolean
  treeColumn?: string
  treeDepth?: number
  rowMounted?: (element: unknown) => void
}>()

function alignedCells(row: TableFooterRow) {
  if (row.fullWidth) return [{ key: row.key, cell: row.fullWidth, column: undefined, span: Math.max(1, props.columns.length + Number(props.prefix) + Number(props.actions)) }]
  const cells: { key: string; cell?: TableFooterCell; column?: Column; span: number }[] = []
  for (let i = 0; i < props.columns.length;) {
    const column = props.columns[i]
    const cell = Object.hasOwn(row.cells, column.key) ? row.cells[column.key] : undefined
    const span = Number.isInteger(cell?.colSpan) ? Math.max(1, Math.min(cell?.colSpan ?? 1, props.columns.length - i)) : 1
    cells.push({ key: column.key, cell, column, span })
    i += span
  }
  return cells
}
const CellContent = ({ cell }: { cell?: TableFooterCell }) => (cell?.render ? cell.render() : cell?.text ?? null)
const treeIndentStyle = (key: string | number) => (props.treeColumn === key && props.treeDepth != null
  ? { paddingInlineStart: `calc(var(--loom-tree-indent, 1rem) * ${props.treeDepth} + 2.5rem)` }
  : undefined)
</script>

<template>
  <tr
    v-for="row in props.rows"
    :key="row.key"
    :ref="props.rowMounted"
    :class="[props.treeDepth != null ? 'bg-surface-container-high/45 font-medium' : 'border-t border-outline-variant bg-surface-container-high/75 font-semibold', row.class]"
  >
    <td v-if="props.prefix && !row.fullWidth" />
    <td v-for="{ key, cell, column, span } in alignedCells(row)" :key="key" :colspan="span === 1 ? undefined : span" :class="[column?.class, cell?.class]" :style="{ textAlign: cell?.align ?? column?.align }" class="px-4 py-3.5 text-on-surface">
      <div v-if="cell && treeIndentStyle(key)" :style="treeIndentStyle(key)"><CellContent :cell="cell" /></div>
      <CellContent v-else-if="cell" :cell="cell" />
    </td>
    <td v-if="props.actions && !row.fullWidth" />
  </tr>
</template>
