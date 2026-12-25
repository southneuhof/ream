import { computed, nextTick, onUnmounted, shallowRef, watch } from 'vue'
import { toast } from 'vue-sonner'
import { instanceIdentity, recordCacheKey } from '../components/core/useCoreData'
import { provideFormInputPending } from '../components/core/useFormInputState'
import { WriteRefreshError, type RecordLoadContext, type SubmitError } from '../contracts'
import { normalizeQueryFilters, stableToken } from '../query/client'
import { useLoader } from '../query/loader'
import { normalizeWriteError, useFrameworkAdapters } from '../runtime'
import type { FormDraft, FormDraftSnapshot, FormSubmission, FormSubmitOptions } from './contracts'
import { copyValue, equalValue, fieldKeys, mergeInputValues } from './draft'
import type { FormProps } from './props'
import { useFormDraft } from './useFormDraft'
import { useWriteRecovery, WRITE_REFRESH_WARNING } from './writeRecovery'

export function useFormSession<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(
  props: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>,
  events: { updateModel: (v: FormDraftSnapshot<TInput>) => void; submitted: (s: FormSubmission<TOutput, TResult>) => void; error: (e: SubmitError) => void; reset: () => void },
  controlled: boolean,
) {
  const adapters = useFrameworkAdapters()
  const inputPending = provideFormInputPending()
  const fallbackOwner = instanceIdentity('form')
  const readKey = computed(() => recordCacheKey(props.resource ?? props.namespace ?? fallbackOwner, props.id, 'form', props.namespace, props.searchParameters ?? {}))
  const loader = useLoader<RecordLoadContext, FormDraft<TInput> | undefined>({
    key: readKey, load: computed(() => (controlled ? undefined : props.load)),
    context: computed(() => ({ id: props.id, searchParameters: normalizeQueryFilters(props.searchParameters ?? {}) })),
  })
  const { data: loaded, loading, error: loadError } = loader
  type Options = FormSubmitOptions<TInput, TOutput, TResult, TContext>
  const confirmation = shallowRef<NonNullable<Options['confirm']> & { resolve: (accepted: boolean) => void }>()
  const recovery = useWriteRecovery(computed(() => stableToken([props.resource, props.id])))
  const postWriteError = recovery.error
  const attempt = shallowRef<{ promise: Promise<void>; writing: boolean }>()
  const submitPending = computed(() => attempt.value !== undefined)
  const submitting = computed(() => attempt.value?.writing === true)
  let lastEmitted: FormDraftSnapshot<TInput> | undefined
  let loadedValues: FormDraft<TInput> | undefined
  let mounted = true
  const context = () => (props.context ?? {}) as TContext
  const blocked = () => Boolean(props.disabled || loading.value || inputPending.value || postWriteError.value)
  const settleConfirmation = (accepted: boolean) => { confirmation.value?.resolve(accepted); confirmation.value = undefined }

  const draft = useFormDraft<TInput, TOutput, TResult, TKeys, TContext, TFields>({
    definition: () => props, context, initial: () => [props.initialData, controlled ? props.modelValue : undefined],
    disabled: () => Boolean(props.disabled || submitPending.value), blurEnabled: () => !submitPending.value,
    onInvalidate: () => { settleConfirmation(false); if (!submitting.value) attempt.value = undefined },
  })
  const emitModel = () => { if (controlled && mounted) events.updateModel(lastEmitted = draft.draft.value) }

  async function focusInvalid() {
    await nextTick()
    const issue = draft.issues.value.find(({ path: [k] }) => typeof k === 'string' && draft.visibleKeys.value.has(k))
    if (!issue) return
    const el = document.getElementById(draft.arrayFields.id(issue.path)) ?? document.getElementById(draft.arrayFields.id(issue.path.slice(0, 1)))
    const sel = 'input,textarea,select,button,[role="combobox"]'
    el?.scrollIntoView?.({ block: 'nearest' })
    ;(el?.matches(sel) ? el : el?.querySelector<HTMLElement>(sel) ?? el)?.focus()
  }

  function submit(options?: Options): Promise<void> {
    if (postWriteError.value) return Promise.resolve()
    if (attempt.value) return attempt.value.promise
    if (blocked()) return Promise.resolve()
    draft.settle(); draft.showIssues()
    const target = props.submit; const run = options?.run ?? target
    const values = copyValue(options?.values) as object | undefined
    const request = options?.confirm && { ...options.confirm }
    const owns = () => attempt.value?.promise === promise
    const current = () => owns() && props.submit === target && !blocked()
    const promise = Promise.resolve().then(async () => {
      if (!current()) return
      draft.setServerIssues([])
      const result = await draft.validate('submit', undefined, values)
      if (!result.success || !current() || !run) return
      if (request && !(await new Promise<boolean>(resolve => { confirmation.value = { ...request, resolve } }))) return
      if (!current()) return
      const accepted = copyValue(result.data) as Readonly<TOutput>
      try {
        if (props.beforeSubmit && !(await props.beforeSubmit({ output: accepted, original: props.original, draft: draft.draft.value }))) return
        if (!current()) return
        attempt.value = { promise, writing: true }
        const resultValue = await run(result.data, { context: context() })
        if (owns()) events.submitted({ result: resultValue, values: accepted })
      } catch (error) {
        if (!owns()) return
        const normalized = normalizeWriteError(error, props.normalizeError ?? adapters.data.normalizeError)
        if (normalized instanceof WriteRefreshError) {
          postWriteError.value = normalized; toast.warning(WRITE_REFRESH_WARNING)
          events.submitted({ result: normalized.result, values: accepted, refreshError: normalized })
        } else {
          if (normalized.postWrite) postWriteError.value = normalized
          if (normalized.issues) draft.setServerIssues(normalized.issues)
          toast.error(normalized.message); events.error(normalized)
        }
      }
    }).finally(async () => {
      if (!owns()) return
      attempt.value = undefined
      if (draft.issues.value.length) await focusInvalid()
    })
    attempt.value = { promise, writing: false }
    return promise
  }

  const refresh = () => (postWriteError.value instanceof WriteRefreshError ? recovery.retry() : controlled || !props.load ? Promise.resolve() : loader.refresh())
  const applyLoaded = (value: FormDraft<TInput> | undefined) => { if (!controlled && value !== undefined) draft.replaceBaseline([props.initialData, loadedValues = value], 'unedited') }
  const emitDefaults = () => { if (controlled && !equalValue(draft.values.value, mergeInputValues(draft.inputKeys.value, [props.modelValue]))) void nextTick(emitModel) }

  watch(draft.editVersion, emitModel, { flush: 'sync' })
  watch(loaded, applyLoaded, { immediate: true })
  watch(() => props.initialData, v => { if (!controlled) draft.replaceBaseline([v, loadedValues], 'unedited') }, { deep: true })
  watch(() => props.modelValue, v => { if (controlled && !(lastEmitted && equalValue(v, lastEmitted) && equalValue(v, draft.values.value))) draft.replaceBaseline([props.initialData, v], 'controlled') }, { deep: true })
  watch(() => props.submit, () => settleConfirmation(false), { flush: 'sync' })
  watch([() => props.schema, computed(() => JSON.stringify(draft.fields.value.map(f => [f.key, fieldKeys(f)]))), computed(() => JSON.stringify(readKey.value))], ([, , key], [, , prev]) => {
    recovery.reset(); attempt.value = undefined; loadedValues = undefined
    draft.replaceBaseline([props.initialData, controlled ? props.modelValue : undefined], 'initialize')
    if (key === prev) applyLoaded(loaded.value)
    emitDefaults()
  })
  onUnmounted(() => { mounted = false; settleConfirmation(false); attempt.value = undefined; recovery.dispose() })
  draft.start(); emitDefaults()
  return {
    draft, confirmation, settleConfirmation, submitting, submitPending, inputPending, postWriteError, loading, loadError, submit, refresh,
    validate: () => { draft.settle(); return draft.validate() }, reset: () => { draft.reset(); emitModel(); events.reset() },
  }
}
