<script setup lang="ts">
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import { WriteRefreshError } from '../../contracts'
import type { ListViewDeleteState } from './contracts'

defineProps<{ state: ListViewDeleteState; confirm: () => unknown; showError?: boolean; title?: string; message?: string }>()
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <div v-if="showError && state.error" role="alert" class="max-w-64 whitespace-normal text-sm text-error">
    <p>{{ state.error instanceof WriteRefreshError ? 'Changes saved. Could not refresh the data.' : 'The delete may have completed. Check the record before trying again.' }}</p>
    <p>{{ state.error.message }}</p>
    <Button v-if="state.refresh" type="button" variant="text" :disabled="state.refreshing" @click.stop="state.refresh()">Retry refresh</Button>
  </div>
  <Dialog v-if="$slots.default" v-model:open="open">
    <DialogTrigger as-child><slot /></DialogTrigger>
    <DialogContent show-close class="min-w-0 max-h-[95vh]">
      <DialogHeader>
        <DialogTitle>{{ title ?? 'Delete record?' }}</DialogTitle>
        <DialogDescription>{{ message ?? 'This action cannot be undone.' }}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <div class="flex w-full justify-end gap-2">
          <Button type="button" variant="text" :disabled="state.pending" @click="open = false">Cancel</Button>
          <Button type="button" tone="error" :disabled="state.disabled" @click="confirm()">Delete</Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
