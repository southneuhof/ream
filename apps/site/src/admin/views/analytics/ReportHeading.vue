<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { SearchReportQuery } from '@carta/contracts'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'

defineProps<{
  title: string
  description: string
  link?: {
    name: 'analytics-search' | 'analytics-acquisition'
    label: string
    query: SearchReportQuery
  }
}>()
</script>

<template>
  <header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div class="min-w-0">
      <h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">{{ title }}</h1>
      <p class="mt-1 text-sm text-on-surface-variant">{{ description }}</p>
    </div>
    <RouterLink v-if="link" v-slot="{ href, navigate }" :to="{ name: link.name, query: link.query }" custom>
      <Button :href="href" variant="outlined" @click="navigate">
        {{ link.label }}
        <template #trailing-icon><Icon name="arrow-right" /></template>
      </Button>
    </RouterLink>
  </header>
</template>
