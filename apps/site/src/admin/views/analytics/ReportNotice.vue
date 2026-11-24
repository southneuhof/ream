<script setup lang="ts">
import Button from '@southneuhof/loom/components/base/Button.vue'

defineProps<{ loading: boolean; invalidLink: boolean; failed: boolean }>()
defineEmits<{ reset: []; retry: [] }>()
</script>

<template>
  <div v-if="loading" class="border-y border-outline-variant py-4" role="status">
    <span class="sr-only">Loading report</span>
    <div class="grid grid-cols-2 gap-4 motion-safe:animate-pulse sm:grid-cols-4" aria-hidden="true">
      <div v-for="placeholder in 4" :key="placeholder" class="space-y-2 px-3">
        <div class="h-2.5 w-16 rounded-sm bg-surface-container-high" />
        <div class="h-6 w-24 max-w-full rounded-sm bg-surface-container-high" />
      </div>
    </div>
  </div>
  <div v-else-if="invalidLink || failed" class="flex flex-wrap items-center justify-between gap-3 border-y border-outline-variant py-2" role="alert">
    <p class="text-sm">{{ invalidLink ? 'This report link has invalid filters.' : 'Couldn’t load the report.' }}</p>
    <Button v-if="invalidLink" type="button" variant="text" @click="$emit('reset')">Clear filters</Button>
    <Button v-else type="button" variant="text" @click="$emit('retry')">Retry</Button>
  </div>
</template>
