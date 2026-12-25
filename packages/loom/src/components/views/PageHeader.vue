<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { Card, IconButton } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import Icon from '../base/Icon.vue'
import type { RouteTarget } from './contracts'
import { withCurrentQuery } from './routeQuery'

const props = defineProps<{ title?: string; description?: string; backTo?: RouteTarget | 'history'; backLabel?: string }>()
defineSlots<{
  header?: () => unknown
  title?: () => unknown
  description?: () => unknown
  toolbar?: () => unknown
  'header-actions'?: () => unknown
  subbar?: () => unknown
}>()
const router = useRouter()
const ui = useFrameworkUiDefaults()
const backTarget = computed(() => (props.backTo === undefined || props.backTo === 'history' ? undefined : withCurrentQuery(props.backTo, router)))
const backText = computed(() => props.backLabel ?? ui.backLabel ?? 'Back')
</script>

<template>
  <Card variant="outlined" class="bg-surface-container is-page-header gap-0 p-0">
    <header class="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
      <div class="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
        <div class="flex min-w-0 items-center gap-3">
          <RouterLink v-if="backTarget" v-slot="{ href, navigate }" custom :to="backTarget">
            <IconButton type="button" variant="standard" as="a" v-bind="{ href }" :ariaLabel="backText" @click="navigate"><Icon name="arrow-left" /></IconButton>
          </RouterLink>
          <IconButton v-else-if="props.backTo === 'history'" type="button" variant="standard" :ariaLabel="backText" @click="router.back()"><Icon name="arrow-left" /></IconButton>
          <slot name="header">
            <div class="min-w-0">
              <h1 v-if="$slots.title || title" class="text-lg font-semibold leading-6 tracking-tight text-on-surface"><slot name="title">{{ title }}</slot></h1>
              <p v-if="$slots.description || description" class="mt-1 text-sm leading-5 text-on-surface-variant"><slot name="description">{{ description }}</slot></p>
            </div>
          </slot>
        </div>
        <div v-if="$slots.toolbar" class="flex min-w-0 items-center gap-2"><slot name="toolbar" /></div>
      </div>
      <div v-if="$slots['header-actions']" class="flex flex-wrap items-center justify-end gap-2"><slot name="header-actions" /></div>
    </header>
    <div v-if="$slots.subbar" class="border-t border-outline-variant px-5 py-3 sm:px-6"><slot name="subbar" /></div>
  </Card>
</template>
