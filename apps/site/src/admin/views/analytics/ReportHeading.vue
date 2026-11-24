<script setup lang="ts">
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import type { NavigationIcon } from '../../manifest/contract'

defineProps<{ title: string; icon: NavigationIcon }>()
</script>

<template>
  <header class="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <h1 class="flex items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
      <Icon :name="icon" size="2xl" class="shrink-0 text-on-surface-variant" aria-hidden="true" />
      {{ title }}
    </h1>
    <slot />
  </header>
</template>
