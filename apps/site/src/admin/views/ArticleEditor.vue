<script setup lang="ts">
import { master } from '@carta/contracts'
import { NavigationHeader, useRecord } from '@southneuhof/loom'
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useContentLocale } from '../framework/content-locale'
import { masterPublicationStatus } from '../master-data'
import { masters } from '../master-resources'
import Editor from './Editor.vue'

const props = defineProps<{ id: string }>()
const route = useRoute()
const router = useRouter()
const { locale, locales, localeError, localeQuery } = useContentLocale()
const openingLocale = ref<string>()

// The editor navigates its own frame when switching translations.
watch(locale, current => { openingLocale.value ??= current?.name }, { immediate: true })
const { record: article, error } = useRecord(() => openingLocale.value
  ? masters.articles.detail({ id: props.id, searchParameters: { aposLocale: openingLocale.value } }).detail
  : { schema: master, fields: {}, load: () => undefined })

function syncLocale(name: string) {
  if (locale.value?.name !== name && locales.value.some(locale => locale.name === name)) {
    void router.replace({ query: { ...route.query, ...localeQuery(name) } })
  }
}
</script>

<template>
  <Editor v-if="article?.urlPath" :article="{ id, path: article.urlPath }" @locale="syncLocale" />
  <div v-else class="flex flex-col gap-3 p-4">
    <NavigationHeader
      title="Article Detail"
      :description="article && masterPublicationStatus(article)"
      :back-to="{ name: 'articles', query: { aposLocale: undefined } }"
    />
    <p v-if="localeError || error" role="alert">{{ (localeError || error)?.message }}</p>
    <p v-else-if="article" role="status">Set up an Articles index in this language to open the visual Editor.</p>
    <p v-else role="status">Opening Editor…</p>
  </div>
</template>
