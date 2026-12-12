<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { RouteTarget } from './contracts'
import { Card, IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { withCurrentQuery } from './routeQuery'

const props = defineProps<{
  title?: string
  description?: string
  backTo?: RouteTarget | 'history'
  backLabel?: string
}>()

const router = useRouter()
const backTarget = computed(() =>
  props.backTo === undefined || props.backTo === 'history'
    ? undefined
    : withCurrentQuery(props.backTo, router),
)
const ui = useFrameworkUiDefaults()
</script>

<template>
  <Card variant="outlined" class="bg-surface-container is-page-header gap-0 p-0">
    <header class="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
      <div class="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
        <div class="flex min-w-0 items-center gap-3">
          <RouterLink v-if="backTarget" v-slot="{ href, navigate }" custom :to="backTarget">
            <IconButton type="button" variant="standard" as="a" v-bind="{ href }" :ariaLabel="backLabel ?? ui.backLabel ?? 'Back'" @click="navigate">
              <Icon name="arrow-left" />
            </IconButton>
          </RouterLink>
          <IconButton v-else-if="props.backTo === 'history'" type="button" variant="standard" :ariaLabel="backLabel ?? ui.backLabel ?? 'Back'" @click="router.back()">
            <Icon name="arrow-left" />
          </IconButton>

          <slot name="header">
            <div class="min-w-0">
              <h1 v-if="$slots.title || title" class="text-lg font-semibold leading-6 tracking-tight text-on-surface">
                <slot name="title">{{ title }}</slot>
              </h1>
              <p v-if="$slots.description || description" class="mt-1 text-sm leading-5 text-on-surface-variant">
                <slot name="description">{{ description }}</slot>
              </p>
            </div>
          </slot>
        </div>

        <div v-if="$slots.toolbar" class="flex min-w-0 items-center gap-2">
          <slot name="toolbar" />
        </div>
      </div>

      <div v-if="$slots.controls" class="flex flex-wrap items-center justify-end gap-2">
        <slot name="controls" />
      </div>
    </header>

    <div v-if="$slots.subbar" class="border-t border-outline-variant px-5 py-3 sm:px-6">
      <slot name="subbar" />
    </div>
  </Card>
</template>
