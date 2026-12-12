import { ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useFrameworkAdapters } from '../adapters/projectAdapters'
import type { QueryNamespace, QueryValues } from './contracts'

function coerceValue(raw: unknown, fallback: unknown): unknown {
  if (raw == null || raw === '') return fallback
  if (typeof fallback === 'number') {
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  if (typeof fallback === 'boolean') {
    return typeof raw === 'boolean' ? raw : raw === 'true' || raw === 'false' ? raw === 'true' : fallback
  }
  return Array.isArray(fallback) && !Array.isArray(raw) ? [raw] : raw
}

export function coerceQueryValues(raw: QueryValues, defaults: QueryValues): QueryValues {
  const result = Object.entries(raw).map(([key, value]) => [key, coerceValue(value, defaults[key])])
  return { ...defaults, ...Object.fromEntries(result) }
}

const serialize = (values: QueryValues) => JSON.stringify(Object.keys(values).sort().map(key => [key, values[key]]))

export interface NamespacedQueryOptions {
  namespace: MaybeRefOrGetter<QueryNamespace>
  defaults?: MaybeRefOrGetter<QueryValues>
}

export interface NamespacedQuery {
  values: Ref<QueryValues>
  update: (patch: QueryValues) => void
  replace: (values: QueryValues) => void
  reset: () => void
}

export function useNamespacedQuery(options: NamespacedQueryOptions): NamespacedQuery {
  const { query } = useFrameworkAdapters()
  const defaults = () => toValue(options.defaults) ?? {}
  const values = ref<QueryValues>({})
  let applied = ''
  watch(() => toValue(options.namespace), (namespace, _, cleanup) => {
    applied = ''
    const pull = (incoming: QueryValues) => {
      const next = coerceQueryValues(incoming, defaults())
      const serialized = serialize(next)
      if (serialized === applied) return
      applied = serialized
      values.value = next
    }
    cleanup(query.watch(namespace, pull))
    pull(query.read(namespace))
  }, { immediate: true })
  function push(next: QueryValues) {
    values.value = next
    const serialized = serialize(next)
    if (serialized === applied) return
    applied = serialized
    query.write(toValue(options.namespace), next)
  }
  return { values, update: patch => push({ ...values.value, ...patch }), replace: next => push(coerceQueryValues(next, defaults())), reset: () => push({ ...defaults() }) }
}
