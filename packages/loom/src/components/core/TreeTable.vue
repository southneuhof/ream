<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, ref } from 'vue'
import type { TreeTableProps, TableSlots, TreeTableEvents, TreeRowScope } from './contracts'
import type { ResolvedDisplayField } from '../../display/resolveDisplay'
import { collectionContent, useCollection } from './useCollection'
import TableContent from './TableContent.vue'

const props = defineProps<TreeTableProps<TRecord, TQuery, TContext>>()
const emit = defineEmits<TreeTableEvents<TRecord>>()
const slots = defineSlots<TableSlots<TRecord, TQuery, TreeRowScope<TRecord>, ResolvedDisplayField<TRecord, TContext>>>()
const collection = useCollection<TRecord, TQuery>(() => props, {
  onUpdateQuery: value => emit('update:query', value),
})
const content = computed(() => {
  const { rowKey, children, treeColumn, expandedKeys, defaultExpandedKeys, subtreeFooterRows, ...table } = props
  return { ...collectionContent(table, collection), pagination: props.pagination ?? false,
    tree: { rowKey, children, treeColumn, expandedKeys, defaultExpandedKeys, subtreeFooterRows } }
})
const contentRef = ref<{ expandAll: () => void; collapseAll: () => void; reveal: (keys: readonly string[]) => void }>()

defineExpose({
  refresh: collection.refresh,
  query: collection.query,
  updateQuery: collection.updateQuery,
  replaceQuery: collection.replaceQuery,
  expandAll: () => contentRef.value?.expandAll(),
  collapseAll: () => contentRef.value?.collapseAll(),
  reveal: (keys: readonly string[]) => contentRef.value?.reveal(keys),
})

</script>

<template>
  <TableContent
    ref="contentRef"
    v-bind="content"
    @update:expanded-keys="emit('update:expandedKeys', $event)"
    @update:query="collection.updateQuery"
    @update:visible-columns="emit('update:visibleColumns', $event)"
    @update:column-sizing="emit('update:columnSizing', $event)"
    @row-click="(record, index) => emit('row-click', record, index)"
    @row-reorder="emit('row-reorder', $event)"
  >
    <template v-for="name in Object.keys(slots)" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </TableContent>
</template>
