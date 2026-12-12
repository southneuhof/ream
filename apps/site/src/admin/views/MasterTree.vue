<script setup lang="ts">
import type { MasterKind } from '@carta/contracts'
import { TableContent, type CollectionSlotProps } from '@southneuhof/loom'
import { computed } from 'vue'
import { masterTable, type MasterRow } from '../master-resources'
import MasterTranslationActions from './MasterTranslationActions.vue'

const props = defineProps<{
  kind: MasterKind
  collection: CollectionSlotProps<MasterRow>
  language: (locale: string) => string
  visibleColumns: readonly string[]
  namespace: string
}>()
defineSlots<{ 'row-actions': (scope: { record: MasterRow }) => unknown }>()

type TreeRow = MasterRow & { missingSource?: MasterRow }
const rowKey = (record: MasterRow) => JSON.stringify([record.id, record.locale])
const tree = computed(() => ({
  rowKey, children, treeColumn: 'title',
  defaultExpandedKeys: props.collection.query.search ? props.collection.records.map(rowKey) : [],
}))

function children(record: MasterRow): TreeRow[] {
  return [
    ...(record.variants ?? []),
    ...(record.missingLocales ?? []).map(locale => ({
      missingSource: record, id: record.id, locale, title: props.language(locale), slug: '', urlPath: null,
      modified: false, published: false, categoryTitles: [],
    })),
  ]
}
</script>

<template>
  <TableContent
    :key="String(collection.query.search)"
    v-bind="masterTable(kind)"
    :records="collection.records"
    :visible-columns="visibleColumns"
    :namespace="namespace"
    :loading="false"
    :empty="false"
    :pagination="false"
    :query="collection.query"
    :tree="tree"
    @update:query="collection.updateQuery"
  >
    <template #cell:locale="{ record }">{{ language(record.locale) }}</template>
    <template #cell:published="{ record, value }">{{ record.missingSource ? 'Missing' : value }}</template>
    <template #row-actions="{ record }">
      <MasterTranslationActions
        v-if="record.missingSource"
        :kind="kind"
        :record="record.missingSource"
        :locale="record.locale"
      />
      <slot v-else name="row-actions" :record="record" />
    </template>
  </TableContent>
</template>
