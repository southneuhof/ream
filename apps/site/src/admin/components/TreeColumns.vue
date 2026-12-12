<script lang="ts">
import { useStorage } from '@vueuse/core'
import { computed, ref } from 'vue'
import { z } from 'zod'

export function useTreeColumns(namespace: () => string, keys: () => string[]) {
  const hidden = useStorage<string[]>(() => 'ream:' + namespace() + ':hidden-columns', [], undefined, {
    serializer: {
      read: value => z.array(z.string()).catch([]).parse(JSON.parse(value)),
      write: value => JSON.stringify(value),
    },
  })
  const visibleColumns = computed(() => keys().filter(key => key === 'title' || !hidden.value.includes(key)))
  return { visibleColumns, hidden, resetKey: ref(0) }
}
</script>

<script setup lang="ts">
import { Button, Switch } from '@southneuhof/loom-m3-vue'

defineProps<{ columns: readonly { key: string; label: string }[] }>()
const hidden = defineModel<string[]>({ required: true })
const emit = defineEmits<{ reset: [] }>()

function toggle(key: string, visible: boolean) {
  hidden.value = visible ? hidden.value.filter(current => current !== key) : [...hidden.value, key]
}
</script>

<template>
  <label v-for="column in columns.filter(column => column.key !== 'title')" :key="column.key" class="flex items-center justify-between gap-4">
    <span>{{ column.label }}</span>
    <Switch :aria-label="column.label" :model-value="!hidden.includes(column.key)" @update:model-value="toggle(column.key, $event)" />
  </label>
  <Button type="button" variant="text" @click="hidden = []; emit('reset')">Reset columns</Button>
</template>
