<script setup lang="ts">
import Button from '@southneuhof/loom/components/base/Button.vue'
import Spinner from '@southneuhof/loom/components/base/Spinner.vue'

defineProps<{ loading: boolean; invalidLink: boolean; failed: boolean }>()
defineEmits<{ reset: []; retry: [] }>()
</script>

<template>
  <div v-if="loading" class="flex items-center gap-3 rounded-xl border border-outline-variant p-5 text-sm text-on-surface-variant" role="status">
    <Spinner />
    Loading report…
  </div>
  <div v-else-if="invalidLink || failed" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant p-4" role="alert">
    <p class="text-sm">{{ invalidLink ? 'This report link contains invalid filters.' : 'The report could not be loaded.' }}</p>
    <Button v-if="invalidLink" type="button" variant="outlined" @click="$emit('reset')">Clear filters</Button>
    <Button v-else type="button" variant="outlined" @click="$emit('retry')">Try again</Button>
  </div>
</template>
