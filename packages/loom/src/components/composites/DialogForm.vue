<script setup lang="ts" generic="TInput extends object, TOutput extends object, TResult, TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {}">
import { computed, inject, onBeforeUnmount, shallowRef, watch } from 'vue'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import type { FormDraftSnapshot, FormSubmission, FormSubmitOptions } from '../../forms/contracts'
import type { SubmitError } from '../../contracts'
import type { DialogFormCloseReason, DialogFormProps, DialogFormSlots, FormProps } from '../../forms/props'
import { useFormChild } from '../../forms/useFormChild'
import Form from '../core/Form.vue'
import { defaultDataAdapter, normalizeWriteError, resourceRuntimeKey } from '../../runtime'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<DialogFormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> & {
  'onUpdate:modelValue'?: (value: FormDraftSnapshot<TInput>) => void
}>(), { closeOnSubmitted: true })
const open = defineModel<boolean>('open', { default: false })
defineSlots<DialogFormSlots<TInput, TKeys, TOutput, TResult, TContext>>()
const emit = defineEmits<{
  'update:modelValue': [value: FormDraftSnapshot<TInput>]
  submitted: [submission: FormSubmission<TOutput, TResult>]
  error: [error: SubmitError]; reset: []; open: []; close: []
}>()

const { instance, state, actions, slotNames } = useFormChild<TInput, TOutput, TResult, TContext>()
const { dirty, submitting, submitPending, postWriteError, validating, inputPending } = state
const controlled = computed(() => props.modelValue !== undefined || props['onUpdate:modelValue'] !== undefined || !props.submit)
const formProps = computed(() => {
  const { open: _o, title: _t, description: _d, closeOnSubmitted: _c, beforeClose: _b, cancelLabel: _cl, class: _cls, style: _s, modelValue, submit, 'onUpdate:modelValue': _u, ...rest } = props
  return controlled.value ? { ...rest, modelValue, submit, 'onUpdate:modelValue': (value: FormDraftSnapshot<TInput>) => emit('update:modelValue', value) } : { ...rest, submit }
})
const ui = useFrameworkUiDefaults()
const submitLabel = computed(() => props.submitLabel ?? ui.submitLabel)
const data = inject(resourceRuntimeKey, undefined)?.adapters.data ?? defaultDataAdapter
const session = shallowRef(0)
const closing = shallowRef<symbol>()
let submittedAt = 0
watch(open, (value) => {
  if (value) session.value++
  closing.value = undefined
  value ? emit('open') : emit('close')
}, { flush: 'sync' })
onBeforeUnmount(() => { closing.value = undefined })
const checkingClose = computed(() => closing.value !== undefined)
const busy = computed(() => submitting.value || submitPending.value || validating.value)

async function requestClose(reason: DialogFormCloseReason): Promise<boolean> {
  if (!open.value || busy.value || checkingClose.value) return false
  const owner = instance.value
  const attempt = closing.value = Symbol()
  const previousSubmit = submittedAt
  try {
    if (props.beforeClose && !await props.beforeClose({ reason, dirty: dirty.value, submitting: submitting.value, validating: validating.value })) return false
    if (closing.value !== attempt || owner !== instance.value || busy.value || previousSubmit !== submittedAt) return false
    open.value = false
    return true
  } catch (error) {
    if (closing.value === attempt) emit('error', normalizeWriteError(error, props.normalizeError ?? data.normalizeError))
    return false
  } finally {
    if (closing.value === attempt) closing.value = undefined
  }
}
const setOpen = (value: boolean) => { if (value) open.value = true; else if (open.value) void requestClose('dismiss') }
function onSubmitted(submission: FormSubmission<TOutput, TResult>) {
  if (!open.value) return
  emit('submitted', submission)
  if (props.closeOnSubmitted) open.value = false
}
const submit = (options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>) => { submittedAt++; return actions.submit(options) }
defineExpose({ ...state, ...actions, checkingClose, submit, requestClose })
</script>

<template>
  <Dialog :open="open" @update:open="setOpen">
    <DialogTrigger v-if="$slots.trigger" as-child><slot name="trigger" :disabled="false" :set-open="setOpen" /></DialogTrigger>
    <DialogContent show-close class="w-full min-w-0 max-w-6xl max-h-[95vh]" :class="props.class" :style="props.style" :preserve-outside-interaction="getOutsideInteractionSelectors()">
      <DialogHeader :class="{ 'sr-only': !title && !$slots.title && !description && !$slots.description }">
        <DialogTitle :class="{ 'sr-only': !title && !$slots.title }"><slot name="title" :request-close="requestClose">{{ title ?? submitLabel }}</slot></DialogTitle>
        <DialogDescription :class="{ 'sr-only': !description && !$slots.description }"><slot name="description" :request-close="requestClose">{{ description }}</slot></DialogDescription>
      </DialogHeader>
      <div class="flex flex-col gap-5">
        <slot name="before-form" :request-close="requestClose" />
        <Form :key="`${session}-${controlled}`" ref="instance" v-bind="{ ...$attrs, ...formProps } as FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>"
          @submit.capture="submittedAt++" @submitted="onSubmitted" @error="emit('error', $event)" @reset="emit('reset')">
          <template v-for="name in slotNames()" :key="name" #[name]="scope"><slot :name="name" v-bind="scope" /></template>
          <template #form-actions="scope">
            <slot name="form-actions" v-bind="{ ...scope, submit, requestClose }">
              <div class="flex flex-col gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:justify-end">
                <Button type="button" variant="text" class="w-full sm:w-auto" :disabled="disabled || busy || checkingClose" @click="requestClose('cancel')">{{ cancelLabel ?? ui.cancelLabel }}</Button>
                <Button v-if="props.submit" type="submit" class="w-full sm:w-auto" :disabled="disabled || busy || inputPending || postWriteError !== undefined || checkingClose">{{ submitting ? submittingLabel ?? submitLabel : submitLabel }}</Button>
              </div>
            </slot>
          </template>
        </Form>
        <slot name="after-form" :request-close="requestClose" />
      </div>
    </DialogContent>
  </Dialog>
</template>
