<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { ListView } from '@southneuhof/loom'
import { computed } from 'vue'
import TreeColumns, { useTreeColumns } from '../components/TreeColumns.vue'
import EditorLink from '../components/EditorLink.vue'
import { useContentLocale } from '../framework/content-locale'
import { masterData } from '../master-data'
import { masters, masterTable } from '../master-resources'
import MasterDetailDialog from './MasterDetailDialog.vue'
import MasterTree from './MasterTree.vue'

const props = defineProps<{ kind: MasterKind }>()
const { defaultLocale, locales, localeError, localeQuery } = useContentLocale()

const namespace = computed(() => 'masters-' + props.kind)
const { visibleColumns, resetKey, hidden } = useTreeColumns(() => namespace.value, () => Object.keys(masterTable(props.kind).columns))

function language(name: string) {
  return locales.value.find(locale => locale.name === name)?.label ?? name
}

function destination(kind: MasterKind, record: Master) {
  return { name: kind + '-edit', params: { id: record.id }, query: localeQuery(record.locale) }
}
</script>

<template>
  <p v-if="localeError" role="alert">{{ localeError.message }}</p>
  <ListView
    v-else-if="defaultLocale"
    :key="kind"
    :resource="masters[kind]"
    :namespace="namespace"
    :title="masterData[kind].title"
    :update-route="record => destination(kind, record)"
    :export="false"
  >
    <template #column-dialog="{ columns, reset }">
      <TreeColumns v-model="hidden" :columns="columns" @reset="reset(); resetKey++" />
    </template>
    <template #collection="collection">
      <MasterTree
        :kind="kind"
        :collection="collection"
        :language="language"
        :visible-columns="visibleColumns"
        :key="resetKey"
        :namespace="namespace"
      >
        <template #row-actions="{ record }">
          <component :is="collection.rowActions" :record="record" />
        </template>
      </MasterTree>
    </template>
    <template #row-actions="{ record }">
      <MasterDetailDialog :kind="kind" :record="record" :language="language(record.locale)" />
      <EditorLink v-if="record.urlPath" :path="record.urlPath" icon="edit-box" />
    </template>
  </ListView>
</template>
