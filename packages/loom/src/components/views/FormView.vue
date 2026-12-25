<script setup lang="ts" generic="TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown, TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {}, TRecord extends object = object, TId extends RecordIdentity = RecordIdentity">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { isNavigationFailure, NavigationFailureType, onBeforeRouteLeave, useRouter, type RouteLocationRaw } from 'vue-router'
import { toast } from 'vue-sonner'
import { Button, Card, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@southneuhof/loom-m3-vue'
import { WriteRefreshError, type RecordIdentity, type RecordLoadContext, type SubmitError } from '../../contracts'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import type { FormSubmission, FormSubmitOptions } from '../../forms/contracts'
import type { FormProps } from '../../forms/props'
import { useFormChild } from '../../forms/useFormChild'
import { useWriteRecovery } from '../../forms/writeRecovery'
import { stableToken } from '../../query/client'
import { useLoader } from '../../query/loader'
import { checkIdentityValue, resourceFields, sourceScope } from '../../resources/define'
import { routeTarget, useResource } from '../../resources/useResource'
import { useFrameworkAdapters } from '../../runtime'
import LoadingState from '../base/LoadingState.vue'
import Form from '../core/Form.vue'
import { instanceIdentity, recordCacheKey } from '../core/useCoreData'
import type { AfterSubmitContext, FormViewProps, FormViewSlots, RouteTarget } from './contracts'
import PageHeader from './PageHeader.vue'
import { withCurrentQuery } from './routeQuery'

const props = withDefaults(defineProps<FormViewProps<TInput, TOutput, TResult, TKeys, TContext, TFields, TRecord, TId>>(), { defaultTo: undefined, backTo: undefined, disabled: undefined, successMessage: undefined })
defineSlots<FormViewSlots<TInput, TOutput, TResult, TKeys, TContext, TFields>>()
const emit = defineEmits<{ (event: 'submitted', submission: FormSubmission<TOutput, TResult>): void; (event: 'error', error: SubmitError): void }>()
const router = useRouter()
const uiDefaults = useFrameworkUiDefaults()
const resourceApi = useResource(() => props.resource)
const { principalKey, access } = useFrameworkAdapters()
const update = computed(() => (props.mode === 'edit' ? props.resource?.update : undefined))
const create = computed(() => (props.mode === 'create' ? props.resource?.create : undefined))
const page = computed(() => update.value ?? create.value)
const owner = instanceIdentity('form-view')
const scope = computed(() => sourceScope(undefined, props.scope))
const sourceKey = computed(() => recordCacheKey(props.resource?.key ?? owner, props.id, 'edit-record', undefined, scope.value, props.resource && { key: props.resource.key, operation: 'update' }))
const editorKey = computed(() => stableToken([sourceKey.value, principalKey?.(), props.mode, props.form?.resource, props.form?.id, props.form?.namespace, props.form?.searchParameters]))
const original = shallowRef<TRecord>()
const reader = useLoader<RecordLoadContext, TRecord | undefined>({
  key: sourceKey, enabled: () => original.value === undefined,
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
const saved = shallowRef<{ result: TResult; values: Readonly<TOutput>; original?: TRecord }>()
const navFailed = ref(false)
const recovery = useWriteRecovery(editorKey)
watch(editorKey, () => { original.value = undefined; saved.value = undefined; navFailed.value = false; recovery.reset() }, { flush: 'sync' })
watch([editorKey, reader.data, reader.fetching], ([, record, fetching]) => { if (record && !fetching && !original.value) original.value = record }, { immediate: true })

const backTo = computed(() => props.backTo ?? page.value?.backTo ?? routeTarget(props.resource?.list?.route))
const defaultTo = computed(() => props.defaultTo ?? page.value?.defaultTo)
const form = computed<FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> | undefined>(() => {
  const hook: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>['beforeSubmit'] = props.beforeSubmit && (ctx => props.beforeSubmit!({ ...ctx, original: original.value }))
  if (props.form) return { ...props.form, beforeSubmit: hook ?? props.form.beforeSubmit }
  const { resource, id } = props
  const configured = page.value
  const editing = update.value
  const loaded = original.value
  if (!resource || !configured || (editing && (!loaded || id === undefined))) return
  const { entries: fields, labels } = resourceFields<TRecord, object>(resource.fields, configured.fields as Record<string, object>, f => f.input, configured.labels)
  const context = props.context ?? configured.context ?? {}
  const createLoad = create.value?.load
  return {
    schema: configured.schema, fields, labels, sections: configured.sections, validators: configured.validators,
    disabled: props.disabled ?? configured.disabled, submitLabel: configured.submitLabel, submittingLabel: configured.submittingLabel,
    initialData: { ...(loaded && (editing?.toDraft?.(loaded, context) ?? loaded)), ...configured.initialData, ...props.initialData },
    context, id, resource: resource.key, searchParameters: scope.value, original: loaded, beforeSubmit: hook,
    load: createLoad && ((request: RecordLoadContext) => { resourceApi.requireAccess('create'); return createLoad(request) }),
    submit: (output: never, submitScope: { context: never }) => editing && loaded && id !== undefined
      ? resourceApi.save('update', () => editing.submit(output, { ...submitScope, id, original: loaded }), id, loaded)
      : resourceApi.save('create', () => create.value!.submit(output, submitScope)),
  } as unknown as FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>
})

const defaultTarget = (result: TResult) => { const to = defaultTo.value; return typeof to === 'function' ? (to as (r: TResult) => RouteTarget | undefined)(result) : to || undefined }
const savedTarget = computed(() => {
  const value = saved.value
  if (!value) return
  if (defaultTo.value !== undefined) return defaultTarget(value.result)
  const resource = props.resource
  if (resource && ((value.result && typeof value.result === 'object') || value.original)) {
    const row = { ...value.original, ...value.values, ...(value.result && typeof value.result === 'object' ? (value.result as unknown as TRecord) : {}) } as TRecord
    const target = resourceApi.can('detail', row) && routeTarget(resource.detail?.route, resource.identity(row))
    if (target) return target
    if (resourceApi.can('list')) return routeTarget(resource.list?.route)
  }
  return props.completion?.destinations(value.result, value.values, value.original)[0]
})

const submitLabel = computed(() => form.value?.submitLabel ?? uiDefaults.submitLabel)
const { instance, state, actions, slotNames } = useFormChild<TInput, TOutput, TResult, TContext>()
const { draft, dirty, submitting, postWriteError, validating } = state
const pendingLeave = shallowRef<(allow: boolean) => void>()
let allowNextLeave = false
const settlePendingLeave = (allow: boolean) => { const resolve = pendingLeave.value; pendingLeave.value = undefined; resolve?.(allow) }
const submit = (options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>) => (saved.value ? undefined : actions.submit(options))

async function navigate(to: RouteTarget) {
  allowNextLeave = true
  try {
    const failure = await router.replace(to as RouteLocationRaw)
    if (failure && !isNavigationFailure(failure, NavigationFailureType.duplicated)) throw failure
  } finally { allowNextLeave = false }
}
async function retryNavigation() {
  const current = saved.value
  if (!current || recovery.error.value) return
  try { if (savedTarget.value) await navigate(withCurrentQuery(savedTarget.value, router)) }
  catch { if (saved.value === current) navFailed.value = true }
}
async function refresh(): Promise<void> {
  if (recovery.error.value instanceof WriteRefreshError) return recovery.retry(retryNavigation)
  if (update.value && !postWriteError.value) await reader.refresh()
  else await actions.refresh()
}
defineExpose({ ...state, ...actions, submit, refresh, record: computed(() => original.value) })

async function submitted(submission: FormSubmission<TOutput, TResult>) {
  const { result, values, refreshError } = submission
  if ((props.resource || props.completion) && !props.afterSubmit && defaultTo.value !== false) {
    saved.value = { result, values, original: original.value }; navFailed.value = false
    if (refreshError instanceof WriteRefreshError) recovery.error.value = refreshError
  }
  emit('submitted', submission)
  const message = props.successMessage ?? page.value?.successMessage ?? 'Changes saved.'
  if (message && !refreshError) toast.success(message)
  if (saved.value) return retryNavigation()
  let handled = false
  try {
    const target = defaultTarget(result)
    const context: AfterSubmitContext<TResult> = {
      result, defaultTo: target === undefined ? undefined : withCurrentQuery(target, router),
      navigate: to => { handled = true; return navigate(to) }, preventDefaultNavigation: () => { handled = true },
    }
    await props.afterSubmit?.(context)
    if (!handled && context.defaultTo) await navigate(context.defaultTo)
  } catch { toast.error('Changes saved, but the next action could not be completed.') }
}

onBeforeRouteLeave(() => {
  if (allowNextLeave) { allowNextLeave = false; return true }
  if (saved.value || !dirty.value) return true
  settlePendingLeave(false)
  return new Promise<boolean>(resolve => { pendingLeave.value = resolve })
})
const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
onMounted(() => watch(() => !saved.value && dirty.value, (active, _, cleanup) => {
  if (!active) return
  window.addEventListener('beforeunload', beforeUnload)
  cleanup(() => window.removeEventListener('beforeunload', beforeUnload))
}, { immediate: true }))
onBeforeUnmount(() => { settlePendingLeave(false); recovery.dispose() })
</script>

<template>
  <section class="is-form-view flex flex-col gap-2">
    <PageHeader :title="title ?? page?.title" :description="description ?? page?.description" :back-to="backTo === false ? undefined : (backTo ?? 'history')">
      <template v-if="$slots.header" #header><slot name="header" /></template>
      <template v-if="$slots.title" #title><slot name="title" /></template>
      <template v-if="$slots.description" #description><slot name="description" /></template>
      <template v-if="$slots['header-actions']" #header-actions><slot name="header-actions" /></template>
    </PageHeader>
    <Card variant="outlined" class="bg-surface-container gap-4 p-0">
      <div class="p-5 sm:p-6">
        <slot v-if="saved" name="saved" :result="saved.result" :values="saved.values" :retry-navigation="retryNavigation">
          <div class="flex flex-col gap-3" role="status">
            <p v-if="recovery.error.value" role="alert">Changes saved. Could not refresh the data.</p>
            <p v-else-if="navFailed" role="alert">Changes saved. Could not open the next page.</p>
            <p v-else>Changes saved.</p>
            <Button v-if="recovery.error.value" type="button" variant="text" :disabled="recovery.recovering.value" @click="refresh()">Retry refresh</Button>
            <Button v-else-if="savedTarget" type="button" variant="text" @click="retryNavigation()">Continue</Button>
          </div>
        </slot>
        <template v-else-if="!form">
          <slot v-if="reader.loading.value || reader.fetching.value" name="loading"><LoadingState /></slot>
          <slot v-else-if="reader.error.value" name="error" :error="reader.error.value" :refresh="refresh">
            <p role="alert">{{ reader.error.value.message }}</p>
            <Button type="button" variant="text" @click="refresh()">{{ uiDefaults.retryLabel }}</Button>
          </slot>
          <p v-else>{{ uiDefaults.notFoundLabel }}</p>
        </template>
        <slot v-else name="body" v-bind="{ form }">
          <Form :key="editorKey" ref="instance" v-bind="form" @submitted="submitted" @error="emit('error', $event)">
            <template v-for="name in slotNames()" :key="name" #[name]="slotProps"><slot :name="name" v-bind="slotProps ?? {}" /></template>
            <template #form-actions="slotActions">
              <slot name="form-actions" v-bind="{ ...slotActions, refresh }">
                <div class="is-form-view-controls flex flex-col gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:justify-end">
                  <Button type="button" variant="text" class="w-full sm:w-auto" :disabled="submitting || validating" @click="router.back()">Cancel</Button>
                  <Button v-if="form.submit" type="submit" class="w-full sm:w-auto" :disabled="form.disabled === true || slotActions.submitPending || postWriteError !== undefined || slotActions.inputPending">{{ submitting ? form.submittingLabel ?? submitLabel : submitLabel }}</Button>
                </div>
              </slot>
            </template>
          </Form>
        </slot>
      </div>
    </Card>
    <Dialog :open="!!pendingLeave" @update:open="value => { if (!value) settlePendingLeave(false) }">
      <DialogContent show-close class="min-w-0 max-h-[95vh]">
        <DialogHeader><DialogTitle>Discard unsaved changes?</DialogTitle><DialogDescription>You have unsaved changes. If you leave now, they will be lost.</DialogDescription></DialogHeader>
        <DialogFooter>
          <Button type="button" variant="text" @click="settlePendingLeave(false)">Stay</Button>
          <Button type="button" tone="error" @click="settlePendingLeave(true)">Discard changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <footer><slot name="footer" :draft="draft" /></footer>
  </section>
</template>
