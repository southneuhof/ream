<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { Detail } from '@southneuhof/loom'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Dialog from '@southneuhof/loom/components/base/Dialog.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { ref } from 'vue'
import { masters } from '../master-resources'

defineProps<{ kind: MasterKind; record: Master; language: string }>()
const open = ref(false)
</script>

<template>
  <Dialog v-model="open">
    <template #trigger>
      <Button kind="icon" variant="standard" aria-label="Detail" title="Detail" @click.stop="open = true">
        <template #icon><Icon name="eye" size="base" /></template>
      </Button>
    </template>
    <template #title>{{ record.title }}</template>
    <template #description>{{ language }}</template>
    <template #content>
      <!-- @vue-generic {Master} -->
      <Detail
        v-if="open"
        v-bind="masters[kind].detail({ id: record.id, searchParameters: { aposLocale: record.locale } }).detail"
      />
    </template>
  </Dialog>
</template>
