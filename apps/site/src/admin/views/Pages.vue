<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Icon, ListView } from '@southneuhof/loom'
import { IconButton } from '@southneuhof/loom-m3-vue'
import EditorLink from '../components/EditorLink.vue'
import TreeColumns, { useTreeColumns } from '../components/TreeColumns.vue'
import { useContentLocale } from '../framework/content-locale'
import { pages, pageTable } from '../resources'
import { allows } from '../session'
import ContentLanguageSelect from './ContentLanguageSelect.vue'
import PageCreateDialog from './PageCreateDialog.vue'
import PageTree from './PageTree.vue'

const { locale, locales, localeError, changeLocale } = useContentLocale()
const { visibleColumns, hidden, resetKey } = useTreeColumns(() => pages.key, () => Object.keys(pageTable.columns))
</script>

<template>
  <p v-if="localeError" role="alert">{{ localeError.message }}</p>
  <ListView v-if="locale" :resource="pages" :scope="{ aposLocale: locale.name }" title="Pages" :export="false">
    <template v-if="locales.length > 1" #inline-filters>
      <div class="w-56 max-w-full">
        <ContentLanguageSelect data-testid="content-language" :model-value="locale.name" :locales="locales" @update:model-value="changeLocale" />
      </div>
    </template>
    <template v-if="allows('pages.manage')" #resource-action>
      <PageCreateDialog :key="locale.name" :locale="locale" />
    </template>
    <template #column-dialog="{ columns, reset }">
      <TreeColumns v-model="hidden" :columns="columns" @reset="reset(); resetKey++" />
    </template>
    <template #collection="collection">
      <PageTree
        :key="JSON.stringify([locale.name, collection.query.search, resetKey])"
        :collection="collection"
        :visible-columns="visibleColumns"
      >
        <template #row-actions="{ record }">
          <component :is="collection.rowActions" :record="record" />
        </template>
      </PageTree>
    </template>
    <template #row-actions-view="{ record }">
      <EditorLink :path="record.urlPath" />
    </template>
    <template #row-actions="{ record }">
      <PageCreateDialog v-if="allows('pages.manage')" :key="JSON.stringify([locale.name, record.id])" :parent="record" :locale="locale" />
      <RouterLink
        v-if="record.published && allows('analytics.search.read')"
        v-slot="{ href, navigate }"
        :to="{ name: 'analytics-search', query: { pageId: record.id, locale: record.locale.name } }"
        custom
      >
        <IconButton as="a" :href="href" ariaLabel="View analytics" title="View analytics" @click.stop="navigate">
          <Icon name="line-chart" size="base" />
        </IconButton>
      </RouterLink>
    </template>
  </ListView>
</template>
