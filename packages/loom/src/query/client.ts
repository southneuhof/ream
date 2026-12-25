import { inject, onScopeDispose, watch, type App, type InjectionKey, type Ref } from 'vue'
import { CancelledError, isCancelledError, QueryClient, useQueryClient, type Query, type QueryCache } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import type { DataAdapter, QueryRuntimeDefaults } from '../runtime'
import type { RecordIdentity } from '../contracts'

export type QueryNamespace = string
export type QueryValues = Record<string, unknown>
export interface QueryLocationAdapter {
  read: (namespace: QueryNamespace) => QueryValues
  write: (namespace: QueryNamespace, values: QueryValues) => void
  watch: (namespace: QueryNamespace, onChange: (values: QueryValues) => void) => () => void
}
export type QueryKey = readonly unknown[]

export function collectionFilters(values: QueryValues) {
  const { page, pageSize, sort, order, ...filters } = values
  return filters
}

export function normalizeQueryFilters(filters: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value != null && value !== ''))
}

export function stableValue(value: unknown): unknown {
  if (value == null) return null
  if (Array.isArray(value)) return value.map(stableValue)
  if (value instanceof Date) return value.toISOString()
  if (typeof value !== 'object') return value
  const record = value as Record<string, unknown>
  return Object.fromEntries(Object.keys(record).sort().filter(key => record[key] !== undefined).map(key => [key, stableValue(record[key])]))
}

export const stableToken = (value: unknown) => JSON.stringify(stableValue(value))

interface SourceKey { resource: string; operation?: string; namespace?: QueryNamespace; searchParameters?: QueryValues }
export interface CollectionKeyInput extends SourceKey { query?: QueryValues }
export interface RecordKeyInput extends SourceKey { id: RecordIdentity | null; variant: 'display' | 'form' | 'edit-record' }

export const resourceKey = (resource: string): QueryKey => ['resource', resource]
export const collectionKeyPrefix = (resource: string): QueryKey => [...resourceKey(resource), 'list']
export const recordKeyPrefix = (resource: string, id: RecordIdentity | null): QueryKey => [...resourceKey(resource), 'detail', stableValue(id)]
export const resourceOptionsKeyPrefix = (resource: string): QueryKey => [...resourceKey(resource), 'options']
export const isSameKey = (left: QueryKey, right: QueryKey): boolean => JSON.stringify(left) === JSON.stringify(right)

const filtersKey = (values: QueryValues = {}) => stableValue(normalizeQueryFilters(values))
const pagedKey = (prefix: (resource: string) => QueryKey) =>
  ({ resource, operation, namespace, query, searchParameters }: CollectionKeyInput): QueryKey =>
    [...prefix(resource), operation ?? null, namespace ?? null, filtersKey(query), filtersKey(searchParameters)]

export const resourceOptionsKey = pagedKey(resourceOptionsKeyPrefix)
export const collectionKey = pagedKey(collectionKeyPrefix)
export const recordKey = ({ resource, id, variant, namespace, searchParameters, operation }: RecordKeyInput): QueryKey =>
  [...recordKeyPrefix(resource, id), variant, operation ?? null, namespace ?? null, filtersKey(searchParameters)]

export const readFailureFeedbackMetaKey = 'loomReadFailureFeedback'
type Feedback = { apps: number; unsubscribe?: () => void; suppressed: Map<Query, number> }
const feedback = new WeakMap<QueryCache, Feedback>()
const feedbackState = (cache: QueryCache) => {
  let state = feedback.get(cache)
  if (!state) feedback.set(cache, state = { apps: 0, suppressed: new Map() })
  return state
}

export function installReadFailureFeedback(app: App, client: QueryClient): void {
  const cache = client.getQueryCache()
  const state = feedbackState(cache)
  state.apps++
  state.unsubscribe ??= cache.subscribe(event => {
    if (event.type !== 'updated' || event.action.type !== 'error') return
    const { query, action: { error } } = event
    if (isCancelledError(error) || !query.isActive() || query.isStatic() || state.suppressed.has(query)) return
    const normalize = query.meta?.[readFailureFeedbackMetaKey] as DataAdapter['normalizeError'] | undefined
    if (typeof normalize === 'function') toast.error(normalize(error).message)
  })
  app.onUnmount(() => {
    if (--state.apps !== 0) return
    state.unsubscribe?.()
    state.unsubscribe = undefined
  })
}

async function withWriteRefreshFeedbackSuppressed<T>(client: QueryClient, queries: readonly Query[], refresh: () => Promise<T>): Promise<T> {
  const { suppressed } = feedbackState(client.getQueryCache())
  for (const query of queries) suppressed.set(query, (suppressed.get(query) ?? 0) + 1)
  try { return await refresh() } finally {
    for (const query of queries) {
      const count = suppressed.get(query)!
      if (count === 1) suppressed.delete(query)
      else suppressed.set(query, count - 1)
    }
  }
}

export { useQueryClient as useFrameworkQueryClient }
export const missingReadResult = Symbol('loom-missing-result')

export function createFrameworkQueryClient({ retry = 1, ...defaults }: QueryRuntimeDefaults = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        ...defaults,
        retry(failureCount, error) {
          if (failureCount >= retry) return false
          if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') return error.status >= 500 && error.status < 600
          const cause: unknown = error instanceof Error ? error.cause ?? error : error
          return cause instanceof TypeError || cause instanceof Error && cause.name === 'NetworkError'
        },
      },
    },
  })
}

export interface ResourceInvalidation { resource: string; id?: RecordIdentity; outcome?: 'refresh' | 'removed'; related?: readonly string[] }

export async function invalidateResourceData(client: QueryClient, { resource, id, outcome, related }: ResourceInvalidation, suppressFeedback = false): Promise<void> {
  const prefixes = id === undefined ? [resourceKey(resource)] : [collectionKeyPrefix(resource), resourceOptionsKeyPrefix(resource)]
  if (id !== undefined) {
    const queryKey = recordKeyPrefix(resource, id)
    if (outcome === 'removed') {
      await client.cancelQueries({ queryKey })
      client.setQueriesData({ queryKey }, missingReadResult)
      client.removeQueries({ queryKey })
    } else prefixes.push(queryKey)
  }
  for (const key of new Set(related)) if (key !== resource) prefixes.push(resourceKey(key))
  const cache = client.getQueryCache()
  const targets = prefixes.flatMap(queryKey => cache.findAll({ queryKey }))
  const active = new Map<Query, number>()
  for (const query of targets) if (query.isActive() && !query.isStatic()) active.set(query, query.state.dataUpdateCount)
  const refresh = () => Promise.allSettled(targets.map(({ queryKey }) => client.invalidateQueries({ queryKey, exact: true }, { throwOnError: true })))
  const results = await (suppressFeedback ? withWriteRefreshFeedbackSuppressed(client, [...active.keys()], refresh) : refresh())
  const failures = results.filter(result => result.status === 'rejected')
  const failure = failures.find(result => !isCancelledError(result.reason))
  if (failure) throw failure.reason
  if (failures.length || [...active].some(([query, count]) => query.state.dataUpdateCount === count)) throw new CancelledError()
}

type TrackedLoader = { loading: Readonly<Ref<boolean>>; error: Readonly<Ref<unknown>> }

export function createPageReadiness(element: HTMLElement) {
  const currentLoaders = new Set<TrackedLoader>()
  let settled = false
  let evaluation = 0

  function publish(state: 'loading' | 'ready' | 'error', error?: unknown) {
    element.dataset.pageState = state
    const message = error && typeof error === 'object' && 'message' in error ? error.message : undefined
    if (typeof message === 'string' && message) element.dataset.pageError = message
    else delete element.dataset.pageError
  }

  function evaluate(ready = false) {
    const current = [...currentLoaders]
    const error = current.find(loader => loader.error.value)?.error.value
    const loading = current.some(loader => loader.loading.value)
    if (!error && !loading && !ready) return false
    publish(error ? 'error' : loading ? 'loading' : 'ready', error)
    return true
  }

  function schedule() {
    const ticket = ++evaluation
    const current = () => settled && ticket === evaluation
    queueMicrotask(() => {
      if (!current() || evaluate()) return
      const finish = () => current() && evaluate(true)
      const view = element.ownerDocument.defaultView
      if (view?.requestAnimationFrame) view.requestAnimationFrame(() => view.requestAnimationFrame(finish))
      else setTimeout(finish, 0)
    })
  }

  return {
    begin() { currentLoaders.clear(); settled = false; evaluation++; publish('loading') },
    settle() { settled = true; schedule() },
    fail(error?: unknown) { evaluation++; settled = true; publish('error', error) },
    track(loading: TrackedLoader['loading'], error: TrackedLoader['error']) {
      const loader = { loading, error }
      currentLoaders.add(loader)
      watch([loading, error], ([pending, failure]) => { if (pending || failure) currentLoaders.add(loader); schedule() }, { immediate: true, flush: 'sync' })
      onScopeDispose(() => { currentLoaders.delete(loader); schedule() })
    },
  }
}

export const pageReadinessKey: InjectionKey<ReturnType<typeof createPageReadiness>> = Symbol()
export const usePageReadiness = () => inject(pageReadinessKey, undefined)
