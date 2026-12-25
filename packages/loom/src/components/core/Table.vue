<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed } from 'vue'
import type { TableEvents, TableProps, TableSlots } from './contracts'
import TableContent from './TableContent.vue'
import { collectionContent, collectionSlot, useCollection } from './useCollection'

const props = withDefaults(defineProps<TableProps<TRecord, TQuery, TContext>>(), { pagination: 'auto' })
const emit = defineEmits<TableEvents<TRecord>>()
const slots = defineSlots<TableSlots<TRecord, TQuery>>()
const collection = useCollection<TRecord, TQuery>(() => props, { onUpdateQuery: value => emit('update:query', value) })
const content = computed(() => collectionContent(props, collectionSlot(collection)))
const { empty, resetQuery, ...exposed } = collection
defineExpose({ ...exposed, readReady: computed(() => !collection.loading.value && !collection.error.value) })
</script>

<template>
  <TableContent
    v-bind="content" @update:query="collection.updateQuery" @update:column-sizing="emit('update:columnSizing', $event)"
    @row-click="(record, index) => emit('row-click', record, index)" @row-reorder="emit('row-reorder', $event)"
  >
    <template v-for="name in Object.keys(slots)" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </TableContent>
</template>
