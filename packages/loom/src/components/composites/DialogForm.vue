<script setup lang="ts" generic="TInput extends object, TOutput extends object, TResult, TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {}">
import { computed, inject, onBeforeUnmount, shallowRef, watch } from 'vue'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import type { FormDraftSnapshot, FormExposed, FormSubmission } from '../../forms/contracts'
import type { SubmitError } from '../../contracts/results'
import type { DialogFormCloseReason, DialogFormProps, DialogFormSlots, FormProps } from '../../forms/props'
import Form from '../core/Form.vue'
import { defaultDataAdapter, frameworkAdaptersKey, normalizeWriteError } from '../../adapters/projectAdapters'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<DialogFormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> & {
  'onUpdate:modelValue'?: (value: FormDraftSnapshot<TInput>) => void
}>(), { closeOnSubmitted: true })
const open = defineModel<boolean>('open', { default: false })
const slots = defineSlots<DialogFormSlots<TInput, TKeys, TOutput, TResult, TContext>>()
const emit = defineEmits<{
  'update:modelValue': [value: FormDraftSnapshot<TInput>]
  submitted: [submission: FormSubmission<TOutput, TResult>]
  error: [error: SubmitError]
  reset: []
  open: []; close: []
}>()

const form = shallowRef<FormExposed<TInput, TOutput, TResult, TContext> | null>(null)
const controlled = computed(() => props.modelValue !== undefined || props['onUpdate:modelValue'] !== undefined || !props.submit)
const updateModel = (value: FormDraftSnapshot<TInput>) => emit('update:modelValue', value)
const formProps = computed(() => {
  const { open: dialogOpen, title, description, closeOnSubmitted, beforeClose, cancelLabel, class: dialogClass, style, modelValue, submit, 'onUpdate:modelValue': update, ...rest } = props
  if (controlled.value) return { ...rest, modelValue, submit, 'onUpdate:modelValue': updateModel }
  return { ...rest, submit }
})
const slotNames = () => Object.keys(slots).filter((name) => name === 'loading' || name === 'load-error' || name.startsWith('input:'))
const ui = useFrameworkUiDefaults()
const submitLabel = computed(() => props.submitLabel ?? ui.submitLabel)
const data = inject(frameworkAdaptersKey, null)?.data ?? defaultDataAdapter
const session = shallowRef(0)
const closing = shallowRef<symbol>()
let submittedAt = 0
watch(open, (value) => {
  if (value) session.value++
  closing.value = undefined
  if (value) emit('open')
  else emit('close')
}, { flush: 'sync' })
onBeforeUnmount(() => { closing.value = undefined })
const draft = computed(() => form.value?.draft)
const dirty = computed(() => Boolean(form.value?.dirty))
const submitting = computed(() => Boolean(form.value?.submitting))
const submitPending = computed(() => Boolean(form.value?.submitPending))
const postWriteError = computed(() => form.value?.postWriteError)
const validating = computed(() => Boolean(form.value?.validating))
const inputPending = computed(() => Boolean(form.value?.inputPending))
const checkingClose = computed(() => closing.value !== undefined)
const busy = computed(() => submitting.value || submitPending.value || validating.value)

async function requestClose(reason: DialogFormCloseReason): Promise<boolean> {
  if (!open.value || busy.value || checkingClose.value) return false
  const owner = form.value
  const attempt = closing.value = Symbol()
  const previousSubmit = submittedAt
  try {
    if (props.beforeClose && !await props.beforeClose({ reason, dirty: dirty.value, submitting: submitting.value, validating: validating.value })) return false
    if (closing.value !== attempt || owner !== form.value || busy.value || previousSubmit !== submittedAt) return false
    open.value = false
    return true
  } catch (error) {
    if (closing.value === attempt) emit('error', normalizeWriteError(error, props.normalizeError ?? data.normalizeError))
    return false
  } finally {
    if (closing.value === attempt) closing.value = undefined
  }
}
function setOpen(value: boolean) {
  if (value) open.value = true
  else if (open.value) void requestClose('dismiss')
}
function onSubmitted(submission: FormSubmission<TOutput, TResult>) {
  if (!open.value) return
  emit('submitted', submission)
  if (props.closeOnSubmitted) open.value = false
}
function submit(options?: Parameters<FormExposed<TInput, TOutput, TResult, TContext>['submit']>[0]) {
  submittedAt++
  return form.value?.submit(options)
}
defineExpose({
  draft, dirty, submitting, submitPending, postWriteError, validating, inputPending, checkingClose, submit, requestClose,
  validate: () => form.value?.validate(), reset: () => form.value?.reset(), refresh: () => form.value?.refresh(),
})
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
        <slot name="header" :request-close="requestClose" />
        <Form :key="`${session}-${controlled}`" ref="form" v-bind="{ ...$attrs, ...formProps } as FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>" @submit.capture="submittedAt++"
          @submitted="onSubmitted" @error="emit('error', $event)" @reset="emit('reset')">
          <template v-for="name in slotNames()" :key="name" #[name]="scope"><slot :name="name" v-bind="scope" /></template>
          <template #actions="scope">
            <slot name="actions" v-bind="{ ...scope, submit, requestClose }">
              <div class="flex flex-col gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:justify-end">
                <Button type="button" variant="text" class="w-full sm:w-auto" :disabled="disabled || busy || checkingClose" @click="requestClose('cancel')">{{ cancelLabel ?? ui.cancelLabel }}</Button>
                <Button v-if="props.submit" type="submit" class="w-full sm:w-auto" :disabled="disabled || busy || inputPending || postWriteError !== undefined || checkingClose">{{ submitting ? submittingLabel ?? submitLabel : submitLabel }}</Button>
              </div>
            </slot>
          </template>
        </Form>
        <slot name="footer" :request-close="requestClose" />
      </div>
    </DialogContent>
  </Dialog>
</template>
