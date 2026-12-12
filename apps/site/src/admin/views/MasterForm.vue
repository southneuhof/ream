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
  <FormView
    v-else-if="locale"
    :key="JSON.stringify([kind, id, locale.name])"
    :resource="masters[kind]"
    :mode="id ? 'edit' : 'create'"
    :id="id ? { id, locale: locale.name } : undefined"
    :context="{ aposLocale: locale.name }"
    :title="(id ? 'Edit ' : 'Create ') + masterData[kind].singular"
  />
</template>
