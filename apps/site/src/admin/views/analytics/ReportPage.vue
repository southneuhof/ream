<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import type { AnalyticsPage } from '@carta/contracts'
import EditorLink from '../../components/EditorLink.vue'
import { allows } from '../../session'

defineProps<{ page: AnalyticsPage; drilldown?: RouteLocationRaw; language?: string; allowEditor?: boolean }>()
</script>

<template>
  <div class="flex min-w-36 max-w-96 items-center justify-between gap-2">
    <div class="min-w-0 break-words">
      <RouterLink
        v-if="drilldown"
        :to="drilldown"
        class="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-primary"
      >{{ page.title || page.url }}</RouterLink>
      <span v-else class="font-semibold">{{ page.title || (page.url === '(not set)' ? 'Unattributed' : page.url) }}</span>
      <p v-if="page.title" class="mt-0.5 break-all text-xs text-on-surface-variant">{{ page.url }}</p>
      <p v-if="language" class="mt-0.5 text-xs text-on-surface-variant">{{ language }}</p>
    </div>
    <EditorLink v-if="allowEditor && page.editorPath && allows('pages.edit')" :path="page.editorPath" class="shrink-0" />
  </div>
</template>
