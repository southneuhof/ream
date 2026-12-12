import { computed, shallowRef, watch, type MaybeRefOrGetter, toValue } from 'vue'
import { useFrameworkAdapters } from '../adapters/projectAdapters'
import type { SubmitError } from '../contracts/results'
import type { RawSchema } from '../schemas/contracts'
import { createSchemaRuntime } from '../schemas/schemaRuntime'
import type { QueryValues } from './contracts'
import { normalizeQueryFilters } from './keys'
import { usePageReadiness } from './readiness'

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
    void parseCollectionQuery(query, validator).then(result => {
      if (current) parsed.value = result
    }, failure => {
      if (current) error.value = normalizeError(failure)
    })
  }, { immediate: true, flush: 'sync' })
  usePageReadiness()?.track(pending, error)
  return {
    query: computed(() => toValue(schema) ? parsed.value : normalizeQueryFilters(toValue(values)) as T),
    pending, error,
  }
}
