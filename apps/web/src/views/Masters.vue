<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { ListView } from '@southneuhof/loom'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Switch from '@southneuhof/loom/components/inputs/Switch.vue'
import { useTablePreferences } from '@southneuhof/loom/components/core/useTablePreferences'
import { computed } from 'vue'
import { editUrl } from '../framework/apostrophe/actions'
import { useContentLocale } from '../framework/content-locale'
import { masterData } from '../master-data'
import { masters, masterTable } from '../master-resources'
import MasterDetailDialog from './MasterDetailDialog.vue'
import MasterTree from './MasterTree.vue'

const props = defineProps<{ kind: MasterKind }>()
const { defaultLocale, locales, localeError, localeQuery } = useContentLocale()

const list = computed(() => masters[props.kind].list({ context: {} }))
const table = computed(() => masterTable(props.kind))
const columnKeys = computed(() => Object.keys(table.value.columns))
const columns = useTablePreferences(computed(() => 'masters-' + props.kind), columnKeys, 96)
const visibleColumns = computed(() => ['title', ...columns.visibleKeys.value.filter(key => key !== 'title')])

function setColumnVisible(key: string, visible: boolean) {
  const keys = columns.visibleKeys.value.filter(current => current !== key)
  columns.setVisible(visible ? [...keys, key] : keys)
}

function language(name: string) {
  return locales.value.find(locale => locale.name === name)?.label ?? name
}

function versionIdentity(record: Master) {
  return { id: record.id, locale: record.locale }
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
    v-bind="list"
    :title="masterData[kind].title"
    :create-route="{ name: kind + '-new' }"
    :update-route="record => destination(kind, record)"
    :record-identity="versionIdentity"
    :export="false"
  >
    <!-- @vue-expect-error Loom renders column-dialog but omits it from ListView's slot types. -->
    <template #column-dialog>
      <label v-for="key in columnKeys.filter(key => key !== 'title')" :key="key" class="flex items-center justify-between gap-4">
        <span>{{ table.labels?.[key] ?? key }}</span>
        <Switch :aria-label="table.labels?.[key] ?? key" :model-value="visibleColumns.includes(key)" @update:model-value="setColumnVisible(key, $event)" />
      </label>
      <Button type="button" variant="text" @click="columns.resetColumns()">Reset columns</Button>
    </template>
    <template #collection="collection">
      <MasterTree
        :kind="kind"
        :collection="collection"
        :language="language"
        :visible-columns="visibleColumns"
        :column-sizing="columns.sizes.value"
        @update:column-sizing="columns.setSizes"
      >
        <template #row-actions="{ record }">
          <component :is="collection.rowActions" :record="record" />
        </template>
      </MasterTree>
    </template>
    <template #row-actions="{ record }">
      <MasterDetailDialog :kind="kind" :record="record" :language="language(record.locale)" />
      <Button
        v-if="record.urlPath"
        :href="editUrl(record.urlPath)"
        kind="icon"
        variant="standard"
        aria-label="Open Editor"
        title="Open Editor"
        @click.stop
      >
        <template #icon><Icon name="edit-box" size="base" /></template>
      </Button>
    </template>
  </ListView>
</template>
