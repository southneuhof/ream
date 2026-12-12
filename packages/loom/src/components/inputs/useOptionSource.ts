import { computed, toRef, watch, type Ref } from 'vue'
import type { OptionLoad, OptionLoadContext } from '../../contracts/load'
import type { QueryNamespace } from '../../query/contracts'
import type { CollectionResult } from '../../contracts/results'
import { useLoader } from '../../query/loader'
import { instanceIdentity } from '../core/useCoreData'
import { normalizeQueryFilters, resourceOptionsKey, stableValue } from '../../query/keys'
import { sourceScope, type Source } from '../../resources/source'
import { useCollectionQuery } from '../../query/collectionRequest'
export type OptionReadSource<TOption extends object> = Source<OptionLoadContext, readonly TOption[] | CollectionResult<TOption>, Record<string, never>>
interface OptionSourceProps<TOption extends object> {
  data?: readonly TOption[]; load?: OptionLoad<TOption>; source?: OptionReadSource<TOption>; resource?: string
  searchParameters?: Record<string, unknown>; namespace?: QueryNamespace
}
type SourceContext = { mode: 'data' | 'load' | 'none'; keys: readonly unknown[] }
export function sameOptionKeys(left: readonly unknown[], right: readonly unknown[]) {
  return left.length === right.length && left.every((key, index) => Object.is(key, right[index]))
}
export const sameOptionSourceContext = (left: SourceContext, right: SourceContext) => left.mode === right.mode && sameOptionKeys(left.keys, right.keys)
export const optionParametersKey = (parameters?: Record<string, unknown>) => JSON.stringify(stableValue(normalizeQueryFilters(parameters ?? {})))
export function useOptionSource<TOption extends object>(props: OptionSourceProps<TOption>, identify: (options: readonly TOption[]) => readonly unknown[]) {
  const owner = instanceIdentity('option')
  const searchParameters = () => sourceScope(props.source, props.searchParameters)
  const request = useCollectionQuery<Record<string, never>>({}, () => props.source?.querySchema)
  const source = useLoader<OptionLoadContext, readonly TOption[] | CollectionResult<TOption>>({
    key: computed(() => resourceOptionsKey({
      resource: props.source?.key ?? props.resource ?? owner, operation: props.source?.operation,
      namespace: props.source ? undefined : props.namespace, searchParameters: searchParameters(), query: request.query.value,
    })),
    context: computed(() => ({ query: request.query.value ?? {}, searchParameters: searchParameters() })),
    data: toRef(props, 'data'),
    load: computed(() => {
      const read = props.source
      return read ? context => read.load(context) : props.load
    }),
    enabled: () => request.query.value !== undefined,
  })
  watch(() => props.load, (next, previous) => {
    if (!props.data && next && previous) void source.refresh().catch(() => undefined)
  })
  return {
    externalContext: computed<SourceContext>(() => props.data
      ? { mode: 'data', keys: identify(props.data) }
      : props.source || props.load ? { mode: 'load', keys: [props.source?.key ?? props.resource, props.source?.operation, props.source ? undefined : props.load, props.namespace, optionParametersKey(searchParameters())] }
        : { mode: 'none', keys: [] }),
    options: computed<readonly TOption[]>(() => {
      const result = source.data.value ?? []
      return 'data' in result ? result.data : result
    }),
    error: computed(() => request.error.value ?? source.error.value), loading: computed(() => request.pending.value || source.loading.value), refresh: source.refresh,
  }
}
export function hasOptionSelection(value: unknown): boolean {
  return Array.isArray(value) ? value.length > 0 : value != null && value !== ''
}
export function useOptionSelection<TModel, TContext, TIdentity>({
  model, readContext, sameContext, isStatic, identify, sameIdentity,
}: {
  model: Ref<TModel>; readContext: () => TContext; sameContext: (left: TContext, right: TContext) => boolean
  isStatic: (context: TContext) => boolean; identify: (model: TModel, context: TContext) => TIdentity
  sameIdentity: (left: TIdentity, right: TIdentity) => boolean
}) {
  let previousContext = readContext()
  let previousIdentity = identify(model.value, previousContext)
  return {
    setModelValue(value: TModel) {
      const context = readContext()
      const identity = identify(value, context)
      if (!sameIdentity(identify(model.value, context), identity)) {
        previousIdentity = identity
        model.value = value
      }
    },
    watchSelection(onChange: (event: { change: 'static' | 'stale' | 'model' | 'same'; initial: boolean; contextChanged: boolean; model: TModel }) => void) {
      let initial = true
      watch(() => ({ context: readContext(), value: model.value }), ({ context, value }) => {
        const modelChanged = !sameIdentity(previousIdentity, identify(value, previousContext))
        const contextChanged = !sameContext(previousContext, context)
        previousContext = context
        previousIdentity = identify(value, context)
        const change = (initial || contextChanged) && isStatic(context) ? 'static' : modelChanged ? 'model'
          : contextChanged && hasOptionSelection(value) ? 'stale' : 'same'
        onChange({ change, initial, contextChanged, model: value })
        initial = false
      }, { immediate: true, deep: true })
    },
  }
}
