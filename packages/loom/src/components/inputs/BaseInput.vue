<script setup lang="ts">
import { computed, normalizeClass, useId, type AriaAttributes } from 'vue'
import { twMerge } from 'tailwind-merge'
import type { BaseInputControlBindings } from '../../forms/contracts'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  error?: string
  label?: string
  helperMessage?: string
  id?: string
  ariaDescribedby?: string
  ariaInvalid?: AriaAttributes['aria-invalid']
  ariaRequired?: AriaAttributes['aria-required']
  groupLabel?: boolean
  disabled?: boolean
  required?: boolean
}>(), { ariaInvalid: undefined, ariaRequired: undefined })
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
defineSlots<{
  default(props: { controlBindings: BaseInputControlBindings }): unknown
  label(): unknown
}>()

const id = useId()
const helperId = `${id}-helper`
const errorId = `${id}-error`
const controlBindings = computed<BaseInputControlBindings>(() => {
  const descriptions = new Set(props.ariaDescribedby?.split(/\s+/).filter(Boolean))
  if (props.helperMessage) descriptions.add(helperId)
  if (props.error) descriptions.add(errorId)
  return {
    id: props.id || `${id}-control`, disabled: Boolean(props.disabled), required: Boolean(props.required),
    'aria-describedby': [...descriptions].join(' ') || undefined,
    'aria-invalid': props.error ? 'true' : props.ariaInvalid,
    'aria-required': props.required ? 'true' : props.ariaRequired,
  }
})

function onFocusOut(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget)) return
  emit('validation:touch')
}
</script>

<template>
  <div v-bind="Object.fromEntries(Object.entries($attrs).filter(([key]) => key === 'style' || key === 'tabindex' || key.startsWith('data-') || key.startsWith('aria-')))" @focusout="onFocusOut" :class="twMerge('flex flex-col gap-2', normalizeClass($attrs.class))">
    <div v-if="props.label || $slots.label">
      <component
        :is="groupLabel ? 'span' : 'label'"
        :id="groupLabel ? `${controlBindings.id}-label` : undefined"
        :for="groupLabel ? undefined : controlBindings.id"
        class="text-sm font-medium leading-5 text-on-surface"
      >
        <template v-if="!$slots.label">
          {{ props.label }}
          <span v-if="required" class="text-error" aria-hidden="true">*</span>
        </template>
        <slot v-else name="label"></slot>
      </component>
    </div>
    <slot :control-bindings="controlBindings"></slot>
    <p v-if="props.helperMessage" :id="helperId" class="text-sm text-on-surface/67">{{ props.helperMessage }}</p>
    <p v-if="props.error" :id="errorId" role="alert" class="text-sm leading-5 text-error">{{ props.error }}</p>
  </div>
</template>
