import { computed, nextTick, onUnmounted, shallowRef, watch } from 'vue'
import { isCancelledError } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import { normalizeWriteError, useFrameworkAdapters } from '../adapters/projectAdapters'
import { instanceIdentity, recordCacheKey } from '../components/core/useCoreData'
import { provideFormInputPending } from '../components/core/useFormInputState'
import type { RecordLoadContext } from '../contracts/load'
import { WriteRefreshError, type SubmitError } from '../contracts/results'
import { normalizeQueryFilters, stableValue } from '../query/keys'
import { useLoader } from '../query/loader'
import type { FormDraft, FormDraftSnapshot, FormSubmission, FormSubmitOptions } from './contracts'
import { copyValue, equalValue, fieldKeys, mergeInputValues } from './draft'
import type { FormProps } from './props'
import { useFormDraft } from './useFormDraft'

export function useFormSession<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(
  props: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>,
  events: {
    updateModel: (value: FormDraftSnapshot<TInput>) => void
    submitted: (submission: FormSubmission<TOutput, TResult>) => void
    error: (error: SubmitError) => void
    reset: () => void
  },
  controlled: boolean,
) {
  const adapters = useFrameworkAdapters()
  const inputPending = provideFormInputPending().pending
  const fallbackOwner = instanceIdentity('form')
  const readKey = computed(() => recordCacheKey(props.resource ?? props.namespace ?? fallbackOwner, props.id, 'form', props.namespace, props.searchParameters ?? {}))
  const loader = useLoader<RecordLoadContext, FormDraft<TInput> | undefined>({
    key: readKey, context: computed(() => ({ id: props.id, searchParameters: normalizeQueryFilters(props.searchParameters ?? {}) })),
    load: computed(() => controlled ? undefined : props.load),
  })
  const { data: loaded, loading, error: loadError } = loader
  type Options = FormSubmitOptions<TInput, TOutput, TResult, TContext>
  const confirmation = shallowRef<NonNullable<Options['confirm']> & { resolve: (accepted: boolean) => void }>()
  const postWriteError = shallowRef<SubmitError>()
  const attempt = shallowRef<{ promise: Promise<void>; writing: boolean }>()
  const submitPending = computed(() => attempt.value !== undefined)
  const submitting = computed(() => attempt.value?.writing === true)
  let lastEmitted: FormDraftSnapshot<TInput> | undefined
  let generation = 0
  let mounted = true
  const context = () => (props.context ?? {}) as TContext
  const blocked = () => props.disabled || loading.value || inputPending.value || postWriteError.value
  function settleConfirmation(accepted: boolean) {
    confirmation.value?.resolve(accepted)
    confirmation.value = undefined
  }
  const draft = useFormDraft<TInput, TOutput, TResult, TKeys, TContext, TFields>({
    definition: () => props, context,
    initial: () => [props.initialData, controlled ? props.modelValue : undefined],
    disabled: () => Boolean(props.disabled || submitPending.value),
    blurEnabled: () => !submitPending.value,
    onInvalidate: () => {
      settleConfirmation(false)
      if (!submitting.value) attempt.value = undefined
    },
  })
  function emitModel() {
    if (controlled && mounted) events.updateModel(lastEmitted = draft.draft.value)
  }

  async function focusInvalid() {
    await nextTick()
    const issue = draft.issues.value.find(({ path: [key] }) => typeof key === 'string' && draft.visibleKeys.value.has(key))
    if (!issue) return
    const element = document.getElementById(draft.arrayFields.id(issue.path)) ?? document.getElementById(draft.arrayFields.id(issue.path.slice(0, 1)))
    const selector = 'input,textarea,select,button,[role="combobox"]'
    const control = element?.matches(selector) ? element : element?.querySelector<HTMLElement>(selector) ?? element
    element?.scrollIntoView?.({ block: 'nearest' })
    control?.focus()
  }

  function submit(options?: Options): Promise<void> {
    if (postWriteError.value) return Promise.resolve()
    if (attempt.value) return attempt.value.promise
    if (blocked()) return Promise.resolve()
    draft.settle()
    draft.showIssues()
    const target = props.submit
    const run = options?.run ?? target
    const values = copyValue(options?.values) as object | undefined
    const request = options?.confirm && { ...options.confirm }
    const ownsAttempt = () => attempt.value?.promise === promise
    const current = () => ownsAttempt() && props.submit === target && !blocked()
    const promise = Promise.resolve().then(async () => {
      if (!current()) return
      draft.setServerIssues([])
      const result = await draft.validate('submit', undefined, values)
      if (!result.success || !current() || !run) return
      if (request && !await new Promise<boolean>((resolve) => { confirmation.value = { ...request, resolve } })) return
      if (!current()) return
      const accepted = copyValue(result.data) as Readonly<TOutput>
      try {
        if (props.beforeSubmit && !await props.beforeSubmit({ output: accepted, original: props.original, draft: draft.draft.value })) return
        if (!current()) return
        attempt.value = { promise, writing: true }
        const resultValue = await run(result.data, { outputs: draft.outputs, context: context() })
        if (ownsAttempt()) events.submitted({ result: resultValue, values: accepted })
      } catch (error) {
        if (!ownsAttempt()) return
        const normalized = normalizeWriteError(error, props.normalizeError ?? adapters.data.normalizeError)
        if (normalized instanceof WriteRefreshError) {
          postWriteError.value = normalized
          toast.warning('Changes saved. Could not refresh the data.')
          events.submitted({ result: normalized.result, values: accepted, refreshError: normalized })
        } else {
          if (normalized.postWrite) postWriteError.value = normalized
          if (normalized.issues) draft.setServerIssues(normalized.issues)
          toast.error(normalized.message)
          events.error(normalized)
        }
      }
    }).finally(async () => {
      if (!ownsAttempt()) return
      attempt.value = undefined
      if (draft.issues.value.length) await focusInvalid()
    })
    attempt.value = { promise, writing: false }
    return promise
  }
  const writeTarget = computed(() => JSON.stringify(stableValue([props.resource, props.id])))
  let recovery: { error: WriteRefreshError; target: string; promise: Promise<void> } | undefined
  function refresh(): Promise<void> {
    const error = postWriteError.value
    if (!(error instanceof WriteRefreshError)) return controlled || !props.load ? Promise.resolve() : loader.refresh()
    const target = writeTarget.value
    if (recovery?.error === error && recovery.target === target) return recovery.promise
    const owner = generation
    const current = () => mounted && generation === owner && writeTarget.value === target && postWriteError.value === error
    const promise = Promise.resolve().then(error.refresh).then(() => {
      if (current()) postWriteError.value = undefined
    }, (failure: unknown) => {
      if (current() && !isCancelledError(failure)) toast.warning('Changes saved. Could not refresh the data.')
    }).finally(() => { if (recovery?.promise === promise) recovery = undefined })
    recovery = { error, target, promise }
    return promise
  }
  let loadedValues: FormDraft<TInput> | undefined
  function applyLoaded(value: FormDraft<TInput> | undefined) {
    if (controlled || value === undefined) return
    loadedValues = value
    draft.replaceBaseline([props.initialData, value], 'unedited')
  }
  function emitDefaults() {
    if (controlled && !equalValue(draft.values.value, mergeInputValues(draft.inputKeys.value, [props.modelValue]))) void nextTick(emitModel)
  }

  watch(draft.editVersion, emitModel, { flush: 'sync' })
  watch(loaded, applyLoaded, { immediate: true })
  watch(() => props.initialData, (value) => {
    if (!controlled) draft.replaceBaseline([value, loadedValues], 'unedited')
  }, { deep: true })
  watch(() => props.modelValue, (value) => {
    if (controlled && !(lastEmitted && equalValue(value, lastEmitted) && equalValue(value, draft.values.value))) draft.replaceBaseline([props.initialData, value], 'controlled')
  }, { deep: true })
  watch(() => props.submit, () => settleConfirmation(false), { flush: 'sync' })
  watch(writeTarget, () => { postWriteError.value = undefined })
  const fields = computed(() => JSON.stringify(draft.fields.value.map((field) => [field.key, fieldKeys(field)])))
  const identity = computed(() => JSON.stringify(readKey.value))
  watch([() => props.schema, fields, identity], ([, , key], [, , previous]) => {
    generation += 1
    attempt.value = undefined
    loadedValues = undefined
    draft.clearOutputs()
    draft.replaceBaseline([props.initialData, controlled ? props.modelValue : undefined], 'initialize')
    if (key === previous) applyLoaded(loaded.value)
    emitDefaults()
  })
  onUnmounted(() => {
    mounted = false
    settleConfirmation(false)
    attempt.value = undefined
  })
  draft.start()
  emitDefaults()
  return {
    draft, confirmation, settleConfirmation, submitting, submitPending, inputPending, postWriteError, loading, loadError, submit, refresh,
    validate: () => { draft.settle(); return draft.validate() },
    reset: () => { draft.reset(); emitModel(); events.reset() },
  }
}
