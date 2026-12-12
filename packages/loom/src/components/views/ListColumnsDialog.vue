<script setup lang="ts">
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton, Switch } from '@southneuhof/loom-m3-vue'
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import Icon from '../base/Icon.vue'

const props = defineProps<{
  columns: readonly { key: string; label: string }[]
  visibleColumns: readonly string[]
}>()

const emit = defineEmits<{ 'update:visibleColumns': [columns: string[]]; reset: [] }>()
function toggleColumn(key: string, visible: boolean) {
  emit('update:visibleColumns', visible
    ? [...props.visibleColumns, key]
    : props.visibleColumns.filter((column) => column !== key))
}
</script>

<template>
  <Dialog>
    <DialogTrigger as-child>
      <IconButton variant="standard" ariaLabel="Columns">
        <Icon name="table" />
      </IconButton>
    </DialogTrigger>
    <DialogContent show-close class="min-w-0 max-h-[95vh]" :preserve-outside-interaction="getOutsideInteractionSelectors()">
      <DialogHeader>
        <DialogTitle>Columns</DialogTitle>
        <DialogDescription class="sr-only" />
      </DialogHeader>
      <slot>
        <label v-for="column in columns" :key="column.key" class="flex items-center justify-between gap-4">
          <span>{{ column.label }}</span>
          <Switch v-bind="{ 'aria-label': column.label }" :model-value="visibleColumns.includes(column.key)" @update:model-value="toggleColumn(column.key, $event)" />
        </label>
        <Button type="button" variant="text" @click="emit('reset')">Reset columns</Button>
      </slot>
    </DialogContent>
  </Dialog>
</template>
