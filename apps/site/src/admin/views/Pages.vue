<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ListView } from '@southneuhof/loom'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Switch from '@southneuhof/loom/components/inputs/Switch.vue'
import { useTablePreferences } from '@southneuhof/loom/components/core/useTablePreferences'
import EditorLink from '../components/EditorLink.vue'
import { pages, pageTable } from '../resources'
import { allows } from '../session'
import PageCreateDialog from './PageCreateDialog.vue'
import PageTree from './PageTree.vue'

import { useContentLocale } from '../framework/content-locale'
import ContentLanguageSelect from './ContentLanguageSelect.vue'

const { locale, locales, localeError, changeLocale } = useContentLocale()
const list = computed(() => pages.list({ searchParameters: { aposLocale: locale.value?.name } }))

const columns = useTablePreferences('pages', Object.keys(pageTable.columns), 96)
const visibleColumns = computed(() => ['title', ...columns.visibleKeys.value.filter(key => key !== 'title')])
const optionalFields = [
  { key: 'slug', label: pageTable.labels?.slug ?? 'URL' },
  { key: 'published', label: pageTable.labels?.published ?? 'Status' },
] as const

function setColumnVisible(key: string, visible: boolean) {
  const keys = columns.visibleKeys.value.filter(current => current !== key)
  columns.setVisible(visible ? [...keys, key] : keys)
}
</script>

<template>
  <p v-if="localeError" role="alert">{{ localeError.message }}</p>
  <ListView v-if="locale" v-bind="list" title="Pages" :export="false">
    <template v-if="locales.length > 1" #filters>
      <ContentLanguageSelect class="max-w-56" data-testid="content-language" :model-value="locale.name" :locales="locales" @update:model-value="changeLocale" />
    </template>
    <template v-if="allows('pages.manage')" #resource-action>
      <PageCreateDialog :key="locale.name" :locale="locale" />
    </template>
    <!-- @vue-expect-error Loom renders column-dialog but omits it from ListView's slot types. -->
    <template #column-dialog>
      <label v-for="field in optionalFields" :key="field.key" class="flex items-center justify-between gap-4">
        <span>{{ field.label }}</span>
        <Switch :aria-label="field.label" :model-value="visibleColumns.includes(field.key)" @update:model-value="setColumnVisible(field.key, $event)" />
      </label>
      <Button type="button" variant="text" @click="columns.resetColumns()">Reset columns</Button>
    </template>
    <template #collection="collection">
      <PageTree
        :key="JSON.stringify([locale.name, collection.query.search])"
        :collection="collection"
        :visible-columns="visibleColumns"
        :column-sizing="columns.sizes.value"
        @update:column-sizing="columns.setSizes"
      >
        <template #row-actions="{ record }">
          <component :is="collection.rowActions" :record="record" />
        </template>
      </PageTree>
    </template>
    <template #row-actions-view="{ record }">
      <EditorLink v-if="record.urlPath" :path="record.urlPath" />
    </template>
    <template #row-actions="{ record }">
      <PageCreateDialog v-if="allows('pages.manage')" :key="JSON.stringify([locale.name, record.id])" :parent="record" :locale="locale" />
      <RouterLink
        v-if="record.published && allows('analytics.search.read')"
        v-slot="{ href, navigate }"
        :to="{ name: 'analytics-search', query: { pageId: record.id, locale: record.locale.name } }"
        custom
      >
        <Button :href="href" kind="icon" variant="standard" aria-label="View analytics" title="View analytics" @click.stop="navigate">
          <template #icon><Icon name="line-chart" size="base" /></template>
        </Button>
      </RouterLink>
    </template>
  </ListView>
</template>
