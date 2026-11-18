<script setup lang="ts">
import type { MasterKind, masterFamily } from '@carta/contracts'
import { TreeTableContent, type CollectionSlotProps } from '@southneuhof/loom'
import { computed, ref, watch } from 'vue'
import type { z } from 'zod'
import { masterTable } from '../master-resources'
import MasterTranslationActions from './MasterTranslationActions.vue'

type Family = z.output<typeof masterFamily>
const props = defineProps<{
  kind: MasterKind
  collection: CollectionSlotProps<Family>
  language: (locale: string) => string
  visibleColumns: readonly string[]
  columnSizing: Readonly<Record<string, number>>
}>()
const emit = defineEmits<{ 'update:columnSizing': [sizes: Record<string, number>] }>()
defineSlots<{ 'row-actions': (scope: { record: Family }) => unknown }>()

const toggled = ref<string[]>([])
const searching = computed(() => Boolean(props.collection.query.search))
watch(() => props.collection.query.search, () => { toggled.value = [] })
const families = computed(() => new Map(props.collection.records.map(family => [family.id, family])))
const rowKey = (record: Family) => JSON.stringify([record.id, record.locale])
const branches = computed(() => props.collection.records
  .filter(family => family.variants.length || family.missingLocales.length).map(rowKey))
const expanded = computed(() => branches.value.filter(key => searching.value !== toggled.value.includes(key)))

function setExpanded(keys: string[]) {
  toggled.value = [
    ...toggled.value.filter(key => !branches.value.includes(key)),
    ...branches.value.filter(key => searching.value !== keys.includes(key)),
  ]
}

function children(record: Family): Family[] {
  return [
    ...record.variants.map(variant => ({ ...variant, variants: [], missingLocales: [] })),
    ...record.missingLocales.map(locale => ({
      id: record.id, locale, title: props.language(locale), slug: '', urlPath: null,
      modified: false, published: false, categoryTitles: [], variants: [], missingLocales: [],
    })),
  ]
}

function missingSource(record: Family) {
  const family = families.value.get(record.id)
  return family?.missingLocales.includes(record.locale) ? family : undefined
}
</script>

<template>
  <TreeTableContent
    v-bind="masterTable(kind)"
    :records="collection.records"
    :visible-columns="visibleColumns"
    :column-sizing="columnSizing"
    :meta="collection.meta"
    :loading="collection.loading"
    :empty="collection.empty"
    :error="collection.error"
    :refresh="collection.refresh"
    :query="collection.query"
    :children="children"
    :row-key="rowKey"
    :expanded-keys="expanded"
    tree-column="title"
    pagination="auto"
    @update:query="collection.updateQuery"
    @update:column-sizing="emit('update:columnSizing', $event)"
    @update:expanded-keys="setExpanded"
  >
    <template #cell:locale="{ record }">{{ language(record.locale) }}</template>
    <template #cell:published="{ record, value }">{{ missingSource(record) ? 'Missing' : value }}</template>
    <template #row-actions="{ record }">
      <MasterTranslationActions
        v-if="missingSource(record)"
        :kind="kind"
        :record="missingSource(record)!"
        :locale="record.locale"
      />
      <slot v-else name="row-actions" :record="record" />
    </template>
  </TreeTableContent>
</template>
