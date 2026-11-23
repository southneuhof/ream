<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { FormView } from '@southneuhof/loom'
import { pages } from '../resources'

const props = defineProps<{ id: string }>()
const route = useRoute()
const form = computed(() => pages.update({
  id: props.id,
  searchParameters: { aposLocale: route.query.aposLocale },
}))
</script>

<template>
  <FormView v-bind="form" title="Page settings" />
</template>
