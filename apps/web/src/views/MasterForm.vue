<script setup lang="ts">
import type { MasterKind } from '@carta/contracts'
import { FormView } from '@southneuhof/loom'
import { useContentLocale } from '../framework/content-locale'
import { masterData } from '../master-data'
import { masters } from '../master-resources'

defineProps<{ kind: MasterKind; id?: string }>()
const { locale, localeError } = useContentLocale()
</script>

<template>
  <p v-if="localeError" role="alert">{{ localeError.message }}</p>
  <template v-else-if="locale">
    <FormView
      v-if="id"
      :key="kind + id + locale.name"
      v-bind="masters[kind].update({ id, context: { aposLocale: locale.name }, searchParameters: { aposLocale: locale.name } })"
      :title="'Edit ' + masterData[kind].singular"
    />
    <FormView
      v-else
      :key="kind + locale.name"
      v-bind="masters[kind].create({ context: { aposLocale: locale.name } })"
      :title="'Create ' + masterData[kind].singular"
    />
  </template>
</template>
