<script setup lang="ts">
import * as c from '@carta/contracts'
import { defineForm, DialogForm, Icon, useResource } from '@southneuhof/loom'
import { Button, IconButton } from '@southneuhof/loom-m3-vue'
import { z } from 'zod'
import { pageLabels, pages } from '../resources'

const props = defineProps<{ locale: c.ContentLocale; parent?: c.Page }>()
const { commands } = useResource(pages)
const form = defineForm({
  schema: c.pageCreate.extend({ slug: z.string().optional() }),
  labels: pageLabels,
  fields: {
    title: { renderer: 'text' },
    slug: {
      renderer: 'text',
      props: { readonly: true, disabled: true },
      behavior: {
        derived: ({ draft }) => {
          const slug = c.pagePathFromTitle(draft.title ?? '', props.parent?.slug)
          return slug ? props.locale.prefix + slug : ''
        },
      },
    },
    seoDescription: { renderer: 'textarea' },
  },
  submit: ({ title, seoDescription }) =>
    commands.createPage.run({ title, seoDescription, parentId: props.parent?.id }, props.locale.name),
})
</script>

<template>
  <DialogForm
    v-bind="form"
    :title="parent ? 'New child page' : 'New page'"
    :description="parent ? `Under ${parent.title} (${parent.urlPath})` : undefined"
  >
    <template #trigger>
      <IconButton v-if="parent" type="button" ariaLabel="Add child page">
        <Icon name="add" size="base" />
      </IconButton>
      <Button v-else type="button" variant="filled">
        <template #leading><Icon name="add" /></template>
        Create
      </Button>
    </template>
  </DialogForm>
</template>
