<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed } from 'vue'
import type { TableProps, TableSlots, TableEvents } from './contracts'
import { collectionContent, useCollection } from './useCollection'
import TableContent from './TableContent.vue'

const props = withDefaults(defineProps<TableProps<TRecord, TQuery, TContext>>(), { pagination: 'auto' })
const emit = defineEmits<TableEvents<TRecord>>()
const slots = defineSlots<TableSlots<TRecord, TQuery>>()
const collection = useCollection<TRecord, TQuery>(() => props, {
  onUpdateQuery: value => emit('update:query', value),
})
const content = computed(() => collectionContent(props, collection))

defineExpose({
  refresh: collection.refresh,
  query: collection.query,
  records: collection.records,
  meta: collection.meta,
  context: collection.context,
  loading: collection.loading,
  error: collection.error,
  updateQuery: collection.updateQuery,
  replaceQuery: collection.replaceQuery,
  readReady: computed(() => !collection.loading.value && !collection.error.value),
})

</script>

<template>
  <TableContent
    v-bind="content"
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
