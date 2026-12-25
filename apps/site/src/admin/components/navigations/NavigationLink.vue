<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { Icon } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import type { VisibleNavigationRoute } from '@/manifest'

defineOptions({ inheritAttrs: false })
defineProps<{ entry: VisibleNavigationRoute; active: boolean; mobile?: boolean }>()
const emit = defineEmits<{ activate: [] }>()
const route = useRoute()
</script>

<template>
  <RouterLink v-slot="{ href, navigate }" :to="entry.to" custom>
    <Button
      :href="href"
      :variant="active ? 'tonal' : 'text'"
      :size="mobile ? 'md' : undefined"
      v-bind="{ ...$attrs, 'aria-current': active ? (route.name === entry.name ? 'page' : 'location') : undefined }"
      class="navigation-link justify-start"
      @click="
        (event) => {
          void navigate(event)
          emit('activate')
        }
      "
    >
      <template #leading><Icon :name="entry.icon" /></template>
      <span class="min-w-0 truncate" :class="{ 'flex-1 text-left': mobile }">{{ entry.title }}</span>
      <template v-if="mobile && active" #trailing><Icon name="check" /></template>
    </Button>
  </RouterLink>
</template>

<style>
@property --navigation-link-bg {
  syntax: '<color>';
  inherits: false;
  initial-value: transparent;
}

.navigation-link {
  --navigation-link-bg: transparent;
  background-color: var(--navigation-link-bg);
  transition:
    border-radius var(--m3-action-spatial),
    padding-inline var(--m3-action-spatial),
    --navigation-link-bg var(--m3-action-effects),
    border-color var(--m3-action-effects),
    color var(--m3-action-effects),
    box-shadow var(--m3-action-effects);
}

.navigation-link[data-variant='tonal'] {
  --navigation-link-bg: var(--md-sys-color-secondary-container);
}
</style>
