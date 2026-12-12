<script setup lang="ts">
import { FormView } from '@southneuhof/loom'
import { useContentLocale } from '../framework/content-locale'
import { pages } from '../resources'

defineProps<{ id: string }>()
const { locale, localeError } = useContentLocale()
</script>

<template>
  <p v-if="localeError" role="alert">{{ localeError.message }}</p>
  <FormView v-if="locale" :resource="pages" mode="edit" :id="id" :scope="{ aposLocale: locale.name }" :context="locale" title="Page settings" />
</template>
