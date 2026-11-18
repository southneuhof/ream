<script setup lang="ts">
import { computed, ref } from 'vue'
import { TreeTableContent, type CollectionSlotProps } from '@southneuhof/loom'
import type { PageTreeRow } from '@carta/contracts'
import { pageTable } from '../resources'

const props = defineProps<{
  collection: CollectionSlotProps<PageTreeRow>
  visibleColumns: readonly string[]
  columnSizing: Readonly<Record<string, number>>
}>()
const emit = defineEmits<{ 'update:columnSizing': [sizes: Record<string, number>] }>()

const byParent = computed(() => {
  const groups = new Map<string | null, PageTreeRow[]>()
  for (const page of props.collection.records) {
    const siblings = groups.get(page.parentId)
    if (siblings) siblings.push(page)
    else groups.set(page.parentId, [page])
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
  <TreeTableContent
    v-bind="pageTable"
    :records="byParent.get(null) ?? []"
    :children="page => byParent.get(page.id) ?? []"
    :loading="collection.loading"
    :empty="collection.empty"
    :query="collection.query"
    :visible-columns="visibleColumns"
    :column-sizing="columnSizing"
    :expanded-keys="expanded"
    row-key="id"
    tree-column="title"
    @update:expanded-keys="setExpanded"
    @update:query="collection.updateQuery"
    @update:column-sizing="emit('update:columnSizing', $event)"
  >
    <template #row-actions="{ record }">
      <slot name="row-actions" :record="record" />
    </template>
  </TreeTableContent>
</template>
