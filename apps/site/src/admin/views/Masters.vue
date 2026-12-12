<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { ListView } from '@southneuhof/loom'
import EditorLink from '../components/EditorLink.vue'
import { useContentLocale } from '../framework/content-locale'
import { masterData } from '../master-data'
import { masters, type MasterRow } from '../master-resources'
import MasterTranslationActions from './MasterTranslationActions.vue'
import MasterDetailDialog from './MasterDetailDialog.vue'

defineProps<{ kind: MasterKind }>()
const { defaultLocale, locales, localeError, localeQuery } = useContentLocale()

function language(name: string) {
  return locales.value.find(locale => locale.name === name)?.label ?? name
}

function destination(kind: MasterKind, record: Master) {
  return { name: kind + '-edit', params: { id: record.id }, query: localeQuery(record.locale) }
}

const rowKey = (record: MasterRow) => JSON.stringify([record.id, record.locale])

function children(record: MasterRow): MasterRow[] {
  return [
    ...(record.variants ?? []),
    ...(record.missingLocales ?? []).map(locale => ({
      missingSource: record, id: record.id, locale, title: language(locale), slug: '', urlPath: null,
      modified: false, published: false, categoryTitles: [],
    })),
  ]
}
</script>

<template>
  <p v-if="localeError" role="alert">{{ localeError.message }}</p>
  <ListView
    v-else-if="defaultLocale"
    :key="kind"
    :resource="masters[kind]"
    :namespace="'masters-' + kind"
    :tree="{ rowKey, children, treeColumn: 'title', expandOnSearch: true }"
    :title="masterData[kind].title"
    :update-route="record => destination(kind, record)"
    :export="false"
  >
    <template #cell:locale="{ record }">{{ language(record.locale) }}</template>
    <template #cell:published="{ record, value }">{{ record.missingSource ? 'Missing' : value }}</template>
    <template #row-actions="{ record }">
      <MasterTranslationActions v-if="record.missingSource" :kind="kind" :record="record.missingSource" :locale="record.locale" />
      <template v-else>
        <MasterDetailDialog :kind="kind" :record="record" :language="language(record.locale)" />
        <EditorLink v-if="record.urlPath" :path="record.urlPath" icon="edit-box" />
      </template>
    </template>
  </ListView>
</template>
