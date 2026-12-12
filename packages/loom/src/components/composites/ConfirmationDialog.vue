<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, IconButton, SplitButton } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

type SetOpen = (value: boolean) => void
export type ConfirmationDialogActions = {
  label: string
  appearance?: {
    variant?: 'elevated' | 'filled' | 'tonal' | 'outlined' | 'text' | 'standard'
    kind?: 'button' | 'icon' | 'split'
    color?: 'primary' | 'warning' | 'error' | 'info' | 'success'
    size?: 'square' | 'full'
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
const open = ref(false)
const pending = ref(false)
const setOpen: SetOpen = (value) => { open.value = value }
const ui = useFrameworkUiDefaults()
const actions = computed(() => (props.actions === undefined ? [
  { label: 'Continue', appearance: { variant: 'text' }, onClick: props.onConfirm ?? (() => undefined), onSuccess: props.onSuccess },
  { label: ui.cancelLabel, appearance: { color: 'error', variant: 'filled' }, onClick: props.onCancel ?? (() => undefined) },
] satisfies ConfirmationDialogActions[] : props.actions ?? []).map((action) => {
  const { kind, variant, color, type, disabled } = action.appearance ?? {}
  const tone: 'error' | 'default' = color === 'error' ? 'error' : 'default'
  const buttonVariant = variant === 'standard' ? 'text' : variant
  const iconVariant = variant === 'text' ? 'standard' : variant === 'elevated' ? 'filled' : variant ?? 'filled'
  const splitVariant = variant === 'text' || variant === 'standard' ? 'filled' : variant
  const colors = {
    info: ['bg-info-container text-on-info-container', 'bg-info text-on-info', 'text-info'],
    success: ['bg-success-container text-on-success-container', 'bg-success text-on-success', 'text-success'],
    warning: ['bg-warning-container text-on-warning-container', 'bg-warning text-on-warning', 'text-warning'],
  }
  const classes = color && color in colors ? colors[color as keyof typeof colors] : undefined
  return { action, kind, splitVariant, iconVariant, buttonVariant, bindings: {
    type, tone, disabled: pending.value || disabled,
    ariaLabel: kind === 'icon' ? action.label : undefined,
    class: !pending.value && !disabled && classes?.[variant === 'tonal' ? 0 : !variant || variant === 'filled' ? 1 : 2],
  } }
}))

async function run(action: ConfirmationDialogActions) {
  if (pending.value) return
  pending.value = true
  try {
    await action.onClick(setOpen)
    action.onSuccess?.()
    setOpen(false)
  } catch (error) {
    const report = action.onError ?? props.onError ?? console.error
    report(error)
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
        <template v-for="({ action, kind, splitVariant, iconVariant, buttonVariant, bindings }, index) in actions" :key="index">
          <SplitButton v-if="kind === 'split'" :variant="splitVariant" :tone="bindings.tone" :disabled="bindings.disabled" :menu-enabled="false">
            <template #primary="{ class: segmentClass }">
              <Button :type="bindings.type" :class="[segmentClass, bindings.class]" :disabled="bindings.disabled" @click="run(action)">{{ action.label }}</Button>
            </template>
          </SplitButton>
          <IconButton v-else-if="kind === 'icon'" v-bind="bindings" :variant="iconVariant" @click="run(action)">{{ action.label }}</IconButton>
          <Button v-else v-bind="bindings" :variant="buttonVariant" @click="run(action)">{{ action.label }}</Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
