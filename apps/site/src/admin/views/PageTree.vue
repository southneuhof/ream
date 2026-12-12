<script setup lang="ts">
import { computed, ref } from 'vue'
import { TableContent, type CollectionSlotProps } from '@southneuhof/loom'
import { pages, pageTable, type PageRecord } from '../resources'

const props = defineProps<{
  collection: CollectionSlotProps<PageRecord>
  visibleColumns: readonly string[]
}>()

const byParent = computed(() => {
  const groups = new Map<string | null, PageRecord[]>()
  for (const page of props.collection.records) {
    const parent = page.parentId ?? null
    const siblings = groups.get(parent)
    if (siblings) siblings.push(page)
    else groups.set(parent, [page])
  }
  return groups
})
const branches = computed(() => [...byParent.value.keys()].filter(key => key !== null))
const collapsed = ref<string[]>([])
const expanded = computed(() => branches.value.filter(key => !collapsed.value.includes(key)))

function setExpanded(keys: readonly string[]) {
  collapsed.value = branches.value.filter(key => !keys.includes(key))
}
</script>

<template>
  <TableContent
    v-bind="pageTable"
    :max-column-width="160"
    :namespace="pages.key"
    :records="byParent.get(null) ?? []"
    :loading="collection.loading"
    :empty="collection.empty"
    :query="collection.query"
    :visible-columns="visibleColumns"
    :tree="{ rowKey: 'id', treeColumn: 'title', children: page => byParent.get(page.id) ?? [], expandedKeys: expanded }"
    :pagination="false"
    @update:expanded-keys="setExpanded"
    @update:query="collection.updateQuery"
  >
    <template #row-actions="{ record }">
      <slot name="row-actions" :record="record" />
    </template>
  </TableContent>
</template>
