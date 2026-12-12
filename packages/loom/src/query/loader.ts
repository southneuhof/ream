import { computed, toValue, unref, type MaybeRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { CancelledError, useQuery } from '@tanstack/vue-query'
import { useFrameworkAdapters } from '../adapters/projectAdapters'
import type { Load, LoadSignalContext } from '../contracts/load'
import type { SubmitError } from '../contracts/results'
import { missingReadResult, useFrameworkQueryClient } from './client'
import type { QueryKey } from './contracts'
import { readFailureFeedbackMetaKey } from './feedback'
import { isSameKey } from './keys'
import { usePageReadiness } from './readiness'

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
  const fetching = computed(() => query.isFetching.value)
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

  return { data, error, loading, fetching, refresh }
}
