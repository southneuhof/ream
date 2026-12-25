import { computed, shallowRef, toValue, unref, watch, type MaybeRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { CancelledError, useQuery } from '@tanstack/vue-query'
import { useFrameworkAdapters } from '../runtime'
import type { Load, LoadSignalContext, SubmitError } from '../contracts'
import { createSchemaRuntime, type RawSchema } from '../schemas'
import { isSameKey, missingReadResult, normalizeQueryFilters, readFailureFeedbackMetaKey, useFrameworkQueryClient, usePageReadiness, type QueryKey, type QueryValues } from './client'

export interface LoaderOptions<TContext extends LoadSignalContext, TResult> {
  key: MaybeRefOrGetter<QueryKey>
  context: MaybeRefOrGetter<Omit<TContext, 'signal'>>
  load: MaybeRef<Load<TContext, TResult> | undefined>
  data?: MaybeRef<TResult | undefined>
  enabled?: MaybeRefOrGetter<boolean>
}

export interface LoaderState<TResult> {
  data: Ref<TResult | undefined>
  error: Ref<SubmitError | undefined>
  loading: Ref<boolean>
  fetching: Ref<boolean>
  refresh: () => Promise<void>
}

export function useLoader<TContext extends LoadSignalContext, TResult>(options: LoaderOptions<TContext, TResult>): LoaderState<TResult> {
  const { data: { normalizeError }, principalKey } = useFrameworkAdapters()
  const client = useFrameworkQueryClient()
  const external = computed(() => unref(options.data))
  const loader = computed(() => unref(options.load))
  if (external.value !== undefined && loader.value) throw new Error('[loom] `data` and `load` are alternatives; supply only one.')

  const enabled = computed(() => external.value === undefined && !!loader.value && (toValue(options.enabled) ?? true))
  const queryKey = computed(() => {
    const key = toValue(options.key)
    const principal = principalKey?.()
    return principal === undefined ? key : [...key, { principal }]
  })
  const query = useQuery<TResult | typeof missingReadResult>(computed(() => {
    const context = toValue(options.context)
    const load = loader.value
    return {
      queryKey: queryKey.value,
      enabled: enabled.value,
      meta: { [readFailureFeedbackMetaKey]: normalizeError },
      queryFn: async ({ signal }) => {
        if (!load) throw new CancelledError()
        return await load({ ...context, signal } as TContext) ?? missingReadResult
      },
    }
  }))
  const data = computed(() => external.value !== undefined ? external.value : query.data.value === missingReadResult ? undefined : query.data.value)
  const error = computed(() => enabled.value && query.error.value ? normalizeError(query.error.value) : undefined)
  const loading = computed(() => enabled.value && query.isPending.value)
  usePageReadiness()?.track(computed(() => enabled.value && (query.isPending.value || query.isFetching.value)), error)

  async function refresh() {
    const key = queryKey.value
    const active = client.getQueryCache().find({ queryKey: key, exact: true })
    const count = active?.state.dataUpdateCount
    await query.refetch({ throwOnError: true })
    if (!isSameKey(queryKey.value, key) || active && (active.state.dataUpdateCount === count || active.state.isInvalidated)) {
      throw new CancelledError()
    }
  }

  return { data, error, loading, fetching: query.isFetching, refresh }
}

export async function parseCollectionQuery<T extends object>(values: QueryValues, schema?: RawSchema<object, T>): Promise<T> {
  const query = normalizeQueryFilters(values)
  if (!schema) return query as T
  const result = await createSchemaRuntime(schema).parseAsync(query)
  if (!result.success) throw new Error(`[loom][SURFACE_OPTION_INVALID] Collection query does not match querySchema at "${result.issues[0]?.path.join('.') || '$'}".`)
  const { page, pageSize } = query
  return normalizeQueryFilters({ ...(page !== undefined && { page }), ...(pageSize !== undefined && { pageSize }), ...result.data }) as T
}

export function useCollectionQuery<T extends object>(
  values: MaybeRefOrGetter<QueryValues>,
  schema: MaybeRefOrGetter<RawSchema<object, T> | undefined>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const { data: { normalizeError } } = useFrameworkAdapters()
  const parsed = shallowRef<T>()
  const error = shallowRef<SubmitError>()
  const pending = computed(() => toValue(enabled) && !!toValue(schema) && parsed.value === undefined && error.value === undefined)
  watch([() => toValue(values), () => toValue(schema), () => toValue(enabled)], ([query, validator, active], _, cleanup) => {
    parsed.value = undefined
    error.value = undefined
    if (!validator || !active) return
    let current = true
    cleanup(() => { current = false })
    void parseCollectionQuery(query, validator).then(
      result => { if (current) parsed.value = result },
      failure => { if (current) error.value = normalizeError(failure) },
    )
  }, { immediate: true, flush: 'sync' })
  usePageReadiness()?.track(pending, error)
  return { query: computed(() => toValue(schema) ? parsed.value : normalizeQueryFilters(toValue(values)) as T), pending, error }
}
