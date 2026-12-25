<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

type SetOpen = (value: boolean) => void
export type ConfirmationDialogActions = {
  label: string
  appearance?: {
    variant?: 'elevated' | 'filled' | 'tonal' | 'outlined' | 'text'
    tone?: 'default' | 'error'
    color?: 'primary' | 'error'
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
  }
  onClick: (setOpen: SetOpen) => unknown
  onSuccess?: () => void
  onError?: (error: unknown) => void
}
const props = defineProps<{
  title?: string; message?: string; actions?: ConfirmationDialogActions[] | null
  onConfirm?: (setOpen: SetOpen) => unknown; onCancel?: () => unknown
  onSuccess?: () => void; onError?: (error: unknown) => void; disabled?: boolean
}>()
defineSlots<{
  trigger?: (props: { disabled: boolean; setOpen: SetOpen }) => unknown
  icon?: () => unknown
  title?: () => unknown
  description?: () => unknown
}>()
const open = ref(false)
const pending = ref(false)
const setOpen: SetOpen = (value) => { open.value = value }
const ui = useFrameworkUiDefaults()
const actions = computed<ConfirmationDialogActions[]>(() => props.actions === undefined ? [
  { label: 'Continue', appearance: { variant: 'text' }, onClick: props.onConfirm ?? (() => undefined), onSuccess: props.onSuccess },
  { label: ui.cancelLabel, appearance: { tone: 'error', variant: 'filled' }, onClick: props.onCancel ?? (() => undefined) },
] : props.actions ?? [])

async function run(action: ConfirmationDialogActions) {
  if (pending.value) return
  pending.value = true
  try {
    await action.onClick(setOpen)
    action.onSuccess?.()
    setOpen(false)
  } catch (error) {
    (action.onError ?? props.onError ?? console.error)(error)
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <slot v-if="disabled" name="trigger" :disabled="true" :set-open="setOpen" />
  <Dialog v-else v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger" :disabled="false" :set-open="setOpen" /></DialogTrigger>
    <DialogContent show-close :class="[$attrs.class, { 'pointer-events-none': pending }]">
      <template v-if="$slots.icon" #icon><slot name="icon" /></template>
      <DialogHeader>
        <DialogTitle><slot name="title">{{ title ?? ui.confirmTitle }}</slot></DialogTitle>
        <DialogDescription><slot name="description">{{ message ?? ui.confirmMessage }}</slot></DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button v-for="(action, index) in actions" :key="index" :type="action.appearance?.type ?? 'button'" :variant="action.appearance?.variant"
          :tone="action.appearance?.tone ?? (action.appearance?.color === 'error' ? 'error' : 'default')"
          :disabled="pending || action.appearance?.disabled" @click="run(action)">{{ action.label }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
