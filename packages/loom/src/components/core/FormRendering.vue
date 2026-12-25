<script setup lang="ts" generic="TInput extends object, TKeys extends string">
import { computed, provide, toRaw } from 'vue'
import { groupSections } from '../../display/resolveDisplay'
import type { RuntimeField } from '../../forms/behavior'
import type { BaseInputControlBindings, FormInputSlotProps, FormSection } from '../../forms/contracts'
import { formArrayContextKey } from '../../forms/draft'
import type { useFormDraft } from '../../forms/useFormDraft'
import { rendererCapabilities, useRendererRegistry } from '../../renderers/registry'
import BaseInput from '../inputs/BaseInput.vue'

type DraftSession = Pick<ReturnType<typeof useFormDraft<TInput, object, unknown, TKeys, object, object>>,
  'arrayFields' | 'draft' | 'visibleKeys' | 'visibleFields' | 'issues' | 'validating' |
  'controlGeneration' | 'controlValue' | 'setValue' | 'issueFor' | 'touch' | 'setControlError' | 'validatingField' | 'touchedField'>

const props = defineProps<{ sections?: readonly FormSection<TKeys>[]; context?: object; excludeKeys?: readonly string[]; session: DraftSession }>()
const { session } = props
provide(formArrayContextKey, session.arrayFields)
const renderers = useRendererRegistry('form')

const resolveComponent = (field: RuntimeField<TInput, TKeys>) => (typeof field.renderer === 'string' ? renderers.require(field.renderer) : field.renderer)
const fieldKey = (field: RuntimeField<TInput, TKeys>) => `${typeof field.renderer === 'string' ? field.renderer : field.key}:${session.controlGeneration(field.key)}`

function controlAttrs(field: RuntimeField<TInput, TKeys>, slotted: boolean) {
  const base = {
    id: typeof field.props.id === 'string' ? field.props.id : session.arrayFields.id([field.key]),
    label: field.label, error: session.issueFor(field.key), required: field.required,
    disabled: session.arrayFields.disabled.value || Boolean(field.behavior?.derived) || field.props.disabled === true,
  }
  if (slotted) {
    const { helperMessage, 'aria-invalid': ariaInvalid, 'aria-required': ariaRequired, 'aria-describedby': ariaDescribedby } = field.props
    return {
      ...base, helperMessage: helperMessage as string | undefined, ariaInvalid: ariaInvalid as BaseInputControlBindings['aria-invalid'],
      ariaRequired: ariaRequired as BaseInputControlBindings['aria-required'], ariaDescribedby: ariaDescribedby as string | undefined,
    }
  }
  const caps = rendererCapabilities(toRaw(resolveComponent(field)))
  return { ...field.props, ...(caps?.field && { field: field.key }), ...(caps?.context && !Object.hasOwn(field.props, 'context') && { context: props.context }), ...base }
}

const inputSlotProps = <TKey extends TKeys>(field: RuntimeField<TInput, TKey>, controlBindings: BaseInputControlBindings): FormInputSlotProps<TInput, TKey> => ({
  value: session.controlValue(field.key) as FormInputSlotProps<TInput, TKey>['value'], draft: session.draft.value,
  field: { key: field.key, renderer: field.renderer, label: field.label, required: field.required, props: { ...field.props }, span: field.span },
  setValue: v => session.setValue(field.key, v), setError: m => session.setControlError(field.key, m),
  error: session.issueFor(field.key), controlBindings, touched: session.touchedField(field.key),
  disabled: controlBindings.disabled, validating: session.validatingField(field.key), formValidating: session.validating.value,
})

const formIssues = computed(() => session.issues.value.filter(({ path: [key] }) => typeof key !== 'string' || !session.visibleKeys.value.has(key)))
const fieldGroups = computed(() => groupSections(session.visibleFields.value.filter(f => !props.excludeKeys?.includes(f.key)), f => f.key, props.sections))
</script>

<template>
  <BaseInput v-if="formIssues.length" class="rounded-lg bg-error-container px-4 py-3" :error="formIssues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')" />
  <component :is="group.title ? 'fieldset' : 'div'" v-for="(group, groupIndex) in fieldGroups" :key="group.key" :class="group.title ? ['is-form-section flex min-w-0 flex-col gap-4', groupIndex > 0 && 'border-t border-outline-variant pt-5'] : groupIndex > 0 ? 'border-t border-outline-variant pt-5' : 'contents'">
    <legend v-if="group.title" class="w-full text-sm font-semibold leading-5 text-on-surface">{{ group.title }}</legend>
    <p v-if="group.title && group.description" class="-mt-2 text-sm leading-5 text-on-surface-variant">{{ group.description }}</p>
    <div class="grid grid-cols-12 gap-x-6 gap-y-5">
      <div v-for="field in group.entries" :key="field.key" class="is-form-field min-w-0" :style="{ gridColumn: `span ${Math.min(12, Math.max(1, field.span ?? 12))}` }">
        <BaseInput v-if="$slots[`input:${field.key}`]" :key="fieldKey(field)" v-bind="controlAttrs(field, true)" v-slot="{ controlBindings }" @validation:touch="session.touch(field.key)">
          <slot :name="`input:${field.key}`" v-bind="inputSlotProps(field, controlBindings)" />
        </BaseInput>
        <component v-else :is="resolveComponent(field)" :key="fieldKey(field)" v-bind="controlAttrs(field, false)" :model-value="session.controlValue(field.key)" @update:model-value="session.setValue(field.key, $event)" @validation:touch="session.touch(field.key)" @validation:error="session.setControlError(field.key, $event)" />
      </div>
    </div>
  </component>
</template>
