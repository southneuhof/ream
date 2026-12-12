<script setup lang="ts" generic="TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown, TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {}, TRecord extends object = object, TId extends RecordIdentity = RecordIdentity">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useSlots, watch } from 'vue'
import { onBeforeRouteLeave, useRouter, isNavigationFailure, NavigationFailureType, type RouteLocationRaw } from 'vue-router'
import { toast } from 'vue-sonner'
import type { AfterSubmitContext, FormViewProps, FormViewSlots, RouteTarget } from './contracts'
import type { FormExposed, FormSubmission } from '../../forms/contracts'
import type { RecordIdentity, RecordLoadContext, SubmitError } from '../../contracts'
import Form from '../core/Form.vue'
import LoadingState from '../base/LoadingState.vue'
import type { FormProps } from '../../forms/props'
import { useFrameworkAdapters } from '../../adapters/projectAdapters'
import { useLoader } from '../../query/loader'
import { stableValue } from '../../query/keys'
import { resourceFields } from '../../resources/fields'
import { sourceScope } from '../../resources/source'
import { routeTarget, useResource } from '../../resources/useResource'
import { checkIdentityValue } from '../../resources/identity'
import { WriteRefreshError } from '../../contracts/results'
import { recordCacheKey, instanceIdentity } from '../core/useCoreData'
import { Button, Card, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@southneuhof/loom-m3-vue'
import PageHeader from './PageHeader.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { withCurrentQuery } from './routeQuery'

const props = withDefaults(defineProps<FormViewProps<TInput, TOutput, TResult, TKeys, TContext, TFields, TRecord, TId>>(), { defaultTo: undefined, backTo: undefined, disabled: undefined, successMessage: undefined })
defineSlots<FormViewSlots<TInput, TOutput, TResult, TKeys, TContext, TFields>>()
const resourceApi = useResource(() => props.resource)
const { principalKey, access } = useFrameworkAdapters()
const update = computed(() => props.mode === 'edit' ? props.resource?.update : undefined)
const create = computed(() => props.mode === 'create' ? props.resource?.create : undefined)
const page = computed(() => update.value ?? create.value)
const owner = instanceIdentity('form-view')
const scope = computed(() => sourceScope(undefined, props.scope))
const sourceKey = computed(() => recordCacheKey(props.resource?.key ?? owner, props.id, 'edit-record', undefined, scope.value,
  props.resource && { key: props.resource.key, operation: 'update' }))
const editorKey = computed(() => JSON.stringify(stableValue([
  sourceKey.value, principalKey?.(), props.mode, props.form?.resource, props.form?.id, props.form?.namespace, props.form?.searchParameters,
])))
const original = shallowRef<TRecord>()
const reader = useLoader<RecordLoadContext, TRecord | undefined>({
  key: sourceKey,
  enabled: () => original.value === undefined,
  context: computed(() => ({ id: props.id, searchParameters: scope.value })),
  load: computed(() => {
    const load = update.value?.load
    const id = props.id
    if (!load || id === undefined) return undefined
    return async request => {
      checkIdentityValue(props.resource?.key ?? owner, 'update', id)
      if (!access.allows({ operation: 'update', permission: update.value?.permission })) throw new Error('[loom] Resource update is not allowed.')
      const record = await load({ ...request, id })
      if (record) resourceApi.checkRecord('update', id, record)
      return record
    }
  }),
})
type Accepted = {
  result: TResult
  values: Readonly<TOutput>
  original?: TRecord
}
type Completion = { stage: 'accepted' | 'navigation-failed'; saved: Accepted }
  | { stage: 'refresh-failed'; saved: Accepted; error: WriteRefreshError }
const completion = shallowRef<Completion>()
const recovering = ref(false)
watch(editorKey, () => {
  original.value = undefined
  completion.value = undefined
  recovering.value = false
}, { flush: 'sync' })
watch([editorKey, reader.data, reader.fetching], ([, record, fetching]) => {
  if (record && !fetching && !original.value) original.value = record
}, { immediate: true })
const record = computed(() => original.value)
const loadError = computed(() => reader.error.value)
const saved = computed(() => completion.value?.saved)
const backTo = computed(() => props.backTo ?? page.value?.backTo ?? routeTarget(props.resource?.list?.route))
const defaultTo = computed(() => props.defaultTo ?? page.value?.defaultTo)
const form = computed<FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> | undefined>(() => {
  const resource = props.resource
  const configured = page.value
  const beforeSubmit = props.beforeSubmit
  const hook: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>['beforeSubmit'] = beforeSubmit && (context => beforeSubmit({ ...context, original: original.value }))
  if (props.form) return { ...props.form, beforeSubmit: hook ?? props.form.beforeSubmit }
  if (!resource || !configured) return
  const editing = update.value
  const id = props.id
  const loaded = original.value
  if (editing && (!loaded || id === undefined)) return
  const { entries: fields, labels } = resourceFields<TRecord, object>(resource.fields, configured.fields as Record<string, object>, field => field.input, configured.labels)
  const context = props.context ?? configured.context ?? {}
  const initialData = { ...(loaded && (editing?.toDraft?.(loaded, context) ?? loaded)), ...configured.initialData, ...props.initialData }
  const load = create.value?.load
  const formConfig = {
    schema: configured.schema, fields, labels, sections: configured.sections, validators: configured.validators,
    disabled: props.disabled ?? configured.disabled, submitLabel: configured.submitLabel, submittingLabel: configured.submittingLabel,
    initialData, context, id, resource: resource.key, searchParameters: scope.value,
    load: load && ((request: RecordLoadContext) => { resourceApi.requireAccess('create'); return load(request) }),
    original: loaded, beforeSubmit: hook,
    submit: (output: never, scope: { context: never; outputs: import('../../forms/draft').FormOutputs }) =>
      editing && loaded && id !== undefined
        ? resourceApi.save('update', () => editing.submit(output, { ...scope, id, original: loaded }), id, loaded)
        : resourceApi.save('create', () => create.value!.submit(output, scope)),
  }
  return formConfig as unknown as FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>
})
function defaultTarget(result: TResult) {
  const to = defaultTo.value
  return typeof to === 'function' ? (to as (result: TResult) => RouteTarget | undefined)(result) : to || undefined
}
const savedTarget = computed(() => {
  const value = saved.value
  if (!value) return
  if (defaultTo.value !== undefined) return defaultTarget(value.result)
  const resource = props.resource
  if (resource && value.result && typeof value.result === 'object') {
    const row = { ...value.original, ...value.values, ...value.result as unknown as TRecord }
    if (resourceApi.can('detail', row)) {
      const target = routeTarget(resource.detail?.route, resource.identity(row))
      if (target) return target
    }
    if (resourceApi.can('list')) return routeTarget(resource.list?.route)
  }
  return props.completion?.destinations(value.result, value.values, value.original)[0]
})
const emit = defineEmits<{
  (event: 'submitted', submission: FormSubmission<TOutput, TResult>): void
  (event: 'error', error: SubmitError): void
}>()
const slots = useSlots()
const router = useRouter()
const uiDefaults = useFrameworkUiDefaults()
const submitLabel = computed(() => form.value?.submitLabel ?? uiDefaults.submitLabel)
const instance = shallowRef<FormExposed<TInput, TOutput, TResult, TContext> | null>(null)
const draft = computed(() => instance.value?.draft)
const dirty = computed(() => instance.value?.dirty ?? false)
const submitting = computed(() => instance.value?.submitting ?? false)
const submitPending = computed(() => instance.value?.submitPending ?? false)
const postWriteError = computed(() => instance.value?.postWriteError)
const validating = computed(() => instance.value?.validating ?? false)
const inputPending = computed(() => instance.value?.inputPending ?? false)
const discardDialogOpen = ref(false)
let allowNextLeave = false
let resolvePendingLeave: ((allow: boolean) => void) | undefined
const formSlotNames = () => Object.keys(slots).filter(name => name === 'loading' || name === 'load-error' || name.startsWith('input:'))
const validate = () => instance.value?.validate()
const submit = (options?: Parameters<FormExposed<TInput, TOutput, TResult, TContext>['submit']>[0]) =>
  saved.value ? undefined : instance.value?.submit(options)
const reset = () => instance.value?.reset()

async function refresh(): Promise<void> {
  const state = completion.value
  if (state?.stage === 'refresh-failed') {
    if (recovering.value) return
    recovering.value = true
    try {
      await state.error.refresh()
      if (completion.value !== state) return
      completion.value = { stage: 'accepted', saved: state.saved }
      await retryNavigation()
    } catch {
      if (completion.value === state) toast.warning('Changes saved. Could not refresh the data.')
    } finally {
      if (saved.value === state.saved) recovering.value = false
    }
  } else if (update.value && !postWriteError.value) await reader.refresh()
  else await instance.value?.refresh()
}

defineExpose({ record, draft, dirty, submitting, submitPending, postWriteError, validating, inputPending, validate, submit, reset, refresh })

function settlePendingLeave(allow: boolean) {
  const resolve = resolvePendingLeave
  resolvePendingLeave = undefined
  discardDialogOpen.value = false
  resolve?.(allow)
}

async function navigate(to: RouteTarget) {
  allowNextLeave = true
  try {
    const failure = await router.replace(to as RouteLocationRaw)
    if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) throw failure
  }
  finally { allowNextLeave = false }
}

async function retryNavigation() {
  const state = completion.value
  if (!state || state.stage === 'refresh-failed') return
  try {
    if (savedTarget.value) await navigate(withCurrentQuery(savedTarget.value, router))
  } catch {
    if (completion.value === state) completion.value = { stage: 'navigation-failed', saved: state.saved }
  }
}

async function submitted(submission: FormSubmission<TOutput, TResult>) {
  const { result, values, refreshError } = submission
  if ((props.resource || props.completion) && !props.afterSubmit && defaultTo.value !== false) {
    const saved = { result, values, original: record.value }
    completion.value = refreshError instanceof WriteRefreshError ? { stage: 'refresh-failed', saved, error: refreshError } : { stage: 'accepted', saved }
  }
  emit('submitted', submission)
  const message = props.successMessage ?? page.value?.successMessage ?? 'Changes saved.'
  if (message && !refreshError) toast.success(message)
  if (saved.value) return retryNavigation()

  let handled = false
  try {
    const target = defaultTarget(result)
    const context: AfterSubmitContext<TResult> = {
      result,
      defaultTo: target === undefined ? undefined : withCurrentQuery(target, router),
      navigate: to => { handled = true; return navigate(to) },
      preventDefaultNavigation: () => { handled = true },
    }
    await props.afterSubmit?.(context)
    if (!handled && context.defaultTo) await navigate(context.defaultTo)
  } catch {
    toast.error('Changes saved, but the next action could not be completed.')
  }
}

onBeforeRouteLeave(() => {
  if (allowNextLeave) {
    allowNextLeave = false
    return true
  }
  if (saved.value || !instance.value?.dirty) return true

  settlePendingLeave(false)
  discardDialogOpen.value = true
  return new Promise<boolean>((resolve) => {
    resolvePendingLeave = resolve
  })
})

function beforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  watch(() => !saved.value && dirty.value, (dirty, _, cleanup) => {
    if (!dirty) return
    window.addEventListener('beforeunload', beforeUnload)
    cleanup(() => window.removeEventListener('beforeunload', beforeUnload))
  }, { immediate: true })
})
onBeforeUnmount(() => settlePendingLeave(false))
</script>

<template>
  <section class="is-form-view flex flex-col gap-2">
    <PageHeader :title="title ?? page?.title" :description="description ?? page?.description" :back-to="backTo === false ? undefined : (backTo ?? 'history')">
      <template v-if="$slots.header" #header><slot name="header" /></template>
      <template v-if="$slots.controls" #controls><slot name="controls" /></template>
    </PageHeader>

    <Card variant="outlined" class="bg-surface-container gap-4 p-0">
      <div class="p-5 sm:p-6">
        <slot v-if="saved" name="saved" :result="saved.result" :values="saved.values" :retry-navigation="retryNavigation">
          <div class="flex flex-col gap-3" role="status">
            <p v-if="completion?.stage === 'refresh-failed'" role="alert">Changes saved. Could not refresh the data.</p>
            <p v-else-if="completion?.stage === 'navigation-failed'" role="alert">Changes saved. Could not open the next page.</p>
            <p v-else>Changes saved.</p>
            <Button v-if="completion?.stage === 'refresh-failed'" type="button" variant="text" :disabled="recovering" @click="refresh()">Retry refresh</Button>
            <Button v-else-if="savedTarget"  type="button" variant="text" @click="retryNavigation()">Continue</Button>
          </div>
        </slot>
        <template v-else-if="!form">
          <slot v-if="(reader.loading.value || reader.fetching.value)" name="loading"><LoadingState /></slot>
          <slot v-else-if="loadError" name="load-error" :error="loadError" :refresh="refresh">
            <p role="alert">{{ loadError.message }}</p>
            <Button type="button" variant="text" @click="refresh()">{{ uiDefaults.retryLabel }}</Button>
          </slot>
          <p v-else>{{ uiDefaults.notFoundLabel }}</p>
        </template>
        <slot v-else name="body" v-bind="{ form }">
          <Form :key="editorKey" ref="instance" v-bind="form" @submitted="submitted" @error="emit('error', $event)">
            <template v-for="name in formSlotNames()" #[name]="slotProps" :key="name">
              <slot :name="name" v-bind="slotProps ?? {}" />
            </template>
            <template #actions="actions">
              <slot name="actions" v-bind="{ ...actions, refresh }">
                <div class="is-form-view-controls flex flex-col gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:justify-end">
                  <Button type="button" variant="text" class="w-full sm:w-auto" :disabled="instance?.submitting || instance?.validating" @click="router.back()">Cancel</Button>
                  <Button v-if="form.submit" type="submit" class="w-full sm:w-auto" :disabled="form.disabled === true || actions.submitPending || postWriteError !== undefined || actions.inputPending">{{
                    submitting ? form.submittingLabel ?? submitLabel : submitLabel
                  }}</Button>
                </div>
              </slot>
            </template>
          </Form>
        </slot>
      </div>
    </Card>

    <Dialog :open="discardDialogOpen" @update:open="(value) => { if (!value) settlePendingLeave(false) }">
      <DialogContent show-close class="min-w-0 max-h-[95vh]">
        <DialogHeader>
          <DialogTitle>Discard unsaved changes?</DialogTitle>
          <DialogDescription>You have unsaved changes. If you leave now, they will be lost.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="text" @click="settlePendingLeave(false)">Stay</Button>
          <Button type="button" tone="error" @click="settlePendingLeave(true)">Discard changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <footer><slot name="footer" :draft="draft" /></footer>
  </section>
</template>
