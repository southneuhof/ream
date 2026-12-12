<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { AnalyticsPage } from '@carta/contracts'
import EditorLink from '../../components/EditorLink.vue'
import { allows } from '../../session'

defineProps<{ page: AnalyticsPage; drilldown?: RouteLocationRaw; language?: string; allowEditor?: boolean }>()

function displayPath(url: string) {
  const location = URL.parse(url)
  return location?.origin === window.location.origin ? location.pathname : url
}
</script>

<template>
  <div class="flex min-w-36 max-w-80 items-center justify-between gap-2 whitespace-normal">
    <div class="min-w-0 break-words">
      <RouterLink
        v-if="drilldown"
        :to="drilldown"
        class="font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-primary"
      >{{ page.title || page.url }}</RouterLink>
      <span v-else class="font-medium">{{ page.title || (page.url === '(not set)' ? 'Unattributed' : page.url) }}</span>
      <p v-if="page.title || language" class="mt-0.5 break-words text-xs text-on-surface-variant">
        <template v-if="page.title">{{ displayPath(page.url) }}</template>
        <template v-if="page.title && language"> · </template>
        {{ language }}
      </p>
    </div>
    <EditorLink v-if="allowEditor && page.editorPath && allows('pages.edit')" :path="page.editorPath" class="shrink-0" />
  </div>
</template>
