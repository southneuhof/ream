<script setup lang="ts">
import { computed } from 'vue'
import type { Page, ContentLocale } from '@carta/contracts'
import { DialogForm } from '@southneuhof/loom'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { pages } from '../resources'

const props = defineProps<{ locale: ContentLocale; parent?: Pick<Page, 'id' | 'title' | 'slug' | 'urlPath'> }>()
const form = computed(() => pages.create({
  context: props.locale,
  initialData: props.parent ? { parentId: props.parent.id, parentPath: props.parent.slug } : undefined,
}).form)
</script>

<template>
  <DialogForm
    v-bind="form"
    :title="parent ? 'New child page' : 'New page'"
    :description="parent ? `Under ${parent.title} (${parent.urlPath})` : undefined"
  >
    <template #trigger>
      <Button v-if="parent" type="button" kind="icon" variant="standard" aria-label="Add child page">
        <template #icon><Icon aria-hidden="true" name="add" size="base" /></template>
      </Button>
      <Button v-else type="button">
        <template #icon><Icon aria-hidden="true" name="add" /></template>
        Create
      </Button>
    </template>
  </DialogForm>
</template>
