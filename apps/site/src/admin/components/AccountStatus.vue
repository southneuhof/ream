<script setup lang="ts">
import { StatusChip } from '@southneuhof/loom'

defineProps<{ value: boolean }>()
</script>

<template>
  <StatusChip :color="value ? 'success' : 'neutral'" variant="tonal">{{ value ? 'Active' : 'Disabled' }}</StatusChip>
</template>
