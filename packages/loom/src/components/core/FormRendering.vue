<script setup lang="ts" generic="TInput extends object, TKeys extends string">
import { computed, provide, toRaw } from 'vue'
import type { FormInputSlotProps, FormSection, BaseInputControlBindings } from '../../forms/contracts'
import { groupSections } from '../../display/sections'
import type { RuntimeField } from '../../forms/behavior'
import { formArrayContextKey } from '../../forms/draft'
import type { useFormDraft } from '../../forms/useFormDraft'
import { rendererCapabilities, useRendererRegistry } from '../../renderers/registry'
import BaseInput from '../inputs/BaseInput.vue'

const rendering = defineProps<{
  sections?: readonly FormSection<TKeys>[]
  context?: object
  excludeKeys?: readonly string[]
  session: Pick<ReturnType<typeof useFormDraft<TInput, object, unknown, TKeys, object, object>>,
    'arrayFields' | 'draft' | 'visibleKeys' | 'visibleFields' | 'issues' | 'validating' |
    'controlGeneration' | 'controlValue' | 'setValue' | 'issueFor' | 'touch' | 'setControlError' |
    'validatingField' | 'touchedField'>
}>()

const session = rendering.session
provide(formArrayContextKey, session.arrayFields)
const renderers = useRendererRegistry('form')

function fieldComponentKey(field: RuntimeField<TInput, TKeys>): string {
  return `${typeof field.renderer === 'string' ? field.renderer : field.key}:${session.controlGeneration(field.key)}`
}

function fieldBindings(field: RuntimeField<TInput, TKeys>) {
  return {
    id: typeof field.props.id === 'string' ? field.props.id : session.arrayFields.id([field.key]),
    error: session.issueFor(field.key), required: field.required,
    disabled: session.arrayFields.disabled.value || Boolean(field.behavior?.derived) || field.props.disabled === true,
  }
}

function rendererProps(field: RuntimeField<TInput, TKeys>): Readonly<Record<string, unknown>> {
  const component = typeof field.renderer === 'string' ? renderers.require(field.renderer) : field.renderer
  const capabilities = rendererCapabilities(toRaw(component))
  return {
    ...field.props, label: field.label,
    ...(capabilities?.field && { field: field.key }),
    ...(capabilities?.context && !Object.hasOwn(field.props, 'context') && { context: rendering.context }),
  }
}

function slotBindings(field: RuntimeField<TInput, TKeys>) {
  const { helperMessage, 'aria-invalid': ariaInvalid, 'aria-required': ariaRequired, 'aria-describedby': ariaDescribedby } = field.props
  return {
    ...fieldBindings(field), label: field.label, helperMessage: helperMessage as string | undefined,
    ariaInvalid: ariaInvalid as BaseInputControlBindings['aria-invalid'],
    ariaRequired: ariaRequired as BaseInputControlBindings['aria-required'], ariaDescribedby: ariaDescribedby as string | undefined,
  }
}

function inputSlotProps<TKey extends TKeys>(field: RuntimeField<TInput, TKey>, controlBindings: BaseInputControlBindings): FormInputSlotProps<TInput, TKey> {
  return {
    value: session.controlValue(field.key) as FormInputSlotProps<TInput, TKey>['value'],
    draft: session.draft.value,
    field: { key: field.key, renderer: field.renderer, label: field.label, required: field.required, props: { ...field.props }, span: field.span },
    setValue: (value) => session.setValue(field.key, value),
    setError: (message) => session.setControlError(field.key, message),
    error: session.issueFor(field.key),
    controlBindings,
    touched: session.touchedField(field.key),
    disabled: fieldBindings(field).disabled,
    validating: session.validatingField(field.key),
    formValidating: session.validating.value,
  }
}

const formIssues = computed(() => session.issues.value.filter(({ path: [key] }) =>
  typeof key !== 'string' || !session.visibleKeys.value.has(key),
))

const fieldGroups = computed(() => groupSections(
  session.visibleFields.value.filter((field) => !rendering.excludeKeys?.includes(field.key)),
  (field) => field.key,
  rendering.sections,
))
</script>

<template>
  <BaseInput v-if="formIssues.length > 0" class="rounded-lg bg-error-container px-4 py-3" :error="formIssues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')" />

  <component
    :is="group.title ? 'fieldset' : 'div'"
    v-for="(group, groupIndex) in fieldGroups"
    :key="group.key"
    :class="
      group.title
        ? ['is-form-section flex min-w-0 flex-col gap-4', groupIndex > 0 ? 'border-t border-outline-variant pt-5' : '']
        : groupIndex > 0
          ? 'border-t border-outline-variant pt-5'
          : 'contents'
    "
  >
    <legend v-if="group.title" class="w-full text-sm font-semibold leading-5 text-on-surface">{{ group.title }}</legend>
    <p v-if="group.title && group.description" class="-mt-2 text-sm leading-5 text-on-surface-variant">{{ group.description }}</p>

    <div class="grid grid-cols-12 gap-x-4 gap-y-5">
      <div v-for="field in group.entries" :key="field.key" class="is-form-field min-w-0" :style="{ gridColumn: `span ${Math.min(12, Math.max(1, field.span ?? 12))}` }">
        <BaseInput
          v-if="$slots[`input:${field.key}`]"
          :key="fieldComponentKey(field)"
          v-bind="slotBindings(field)"
          v-slot="{ controlBindings }"
          @validation:touch="session.touch(field.key)"
        >
          <slot :name="`input:${field.key}`" v-bind="inputSlotProps(field, controlBindings)" />
        </BaseInput>

        <component
          v-else
          :is="typeof field.renderer === 'string' ? renderers.require(field.renderer) : field.renderer"
          :key="fieldComponentKey(field)"
          v-bind="{ ...rendererProps(field), ...fieldBindings(field) }"
          :model-value="session.controlValue(field.key)"
          @update:model-value="session.setValue(field.key, $event)"
          @validation:touch="session.touch(field.key)"
          @validation:error="session.setControlError(field.key, $event)"
        />
      </div>
    </div>
  </component>
</template>
