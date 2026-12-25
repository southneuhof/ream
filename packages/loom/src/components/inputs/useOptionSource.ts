import { computed, toRef, toValue, watch, type ExtractPropTypes, type MaybeRef, type MaybeRefOrGetter, type PropType, type Ref } from 'vue'
import type { CollectionLoadContext, CollectionResult, Load, OptionLoad, OptionLoadContext } from '../../contracts'
import { normalizeQueryFilters, resourceOptionsKey, stableToken, type QueryNamespace, type QueryValues } from '../../query/client'
import { useCollectionQuery, useLoader } from '../../query/loader'
import { sourceScope, type Source } from '../../resources/define'
import { instanceIdentity } from '../core/useCoreData'

type Option = Record<string, unknown>
type Options = readonly Option[] | CollectionResult<Option>
type SelectionContext = { static: boolean; pick: string; keys: readonly unknown[] }

export const optionProps = {
  data: Array as PropType<readonly Option[]>,
  load: Function as PropType<OptionLoad<Option>>,
  source: Object as PropType<Source<OptionLoadContext, Options, Record<string, never>>>,
  resource: String,
  namespace: String as PropType<QueryNamespace>,
  searchParameters: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  pick: { type: String, default: 'id' },
  view: { type: String, default: 'name' },
}

const sameKeys = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((k, i) => Object.is(k, b[i]))
export const optionParametersKey = (parameters?: Record<string, unknown>) => stableToken(normalizeQueryFilters(parameters ?? {}))
export const hasOptionSelection = (value: unknown): boolean => Array.isArray(value) ? value.length > 0 : value != null && value !== ''

export function useOptionRequest<TQuery extends QueryValues, TResult>(
  props: { source?: Source<CollectionLoadContext<TQuery>, TResult, TQuery>; load?: Load<CollectionLoadContext<TQuery>, TResult>; namespace?: QueryNamespace; searchParameters?: Record<string, unknown> },
  options: { resource: () => string; operation?: () => string; data?: MaybeRef<TResult | undefined>; query?: MaybeRefOrGetter<QueryValues>; enabled?: MaybeRefOrGetter<boolean> },
) {
  const parameters = computed(() => sourceScope(props.source, props.searchParameters))
  const request = useCollectionQuery<TQuery>(options.query ?? {}, () => props.source?.querySchema, options.enabled)
  const source = useLoader<CollectionLoadContext<TQuery>, TResult>({
    key: () => resourceOptionsKey({
      resource: props.source?.key ?? options.resource(), operation: props.source?.operation ?? options.operation?.(),
      namespace: props.source ? undefined : props.namespace, searchParameters: parameters.value, query: request.query.value,
    }),
    context: () => ({ query: request.query.value ?? {} as TQuery, searchParameters: parameters.value }),
    data: options.data,
    load: computed(() => props.source ? (context) => props.source!.load(context) : props.load),
    enabled: () => (toValue(options.enabled) ?? true) && request.query.value !== undefined,
  })
  return { ...source, parameters, error: computed(() => request.error.value ?? source.error.value), loading: computed(() => request.pending.value || source.loading.value) }
}

export function useOptionSource(props: ExtractPropTypes<typeof optionProps>, identify = (options: readonly Option[]) => options.map((item) => item[props.pick])) {
  const owner = instanceIdentity('option')
  const source = useOptionRequest<Record<string, never>, Options>(props, { resource: () => props.resource ?? owner, data: toRef(props, 'data') })
  watch(() => props.load, (next, prev) => { if (!props.data && next && prev) void source.refresh().catch(() => undefined) })
  const staticKeys = computed(() => props.data && identify(props.data))
  const keys = computed(() => staticKeys.value ?? (props.source || props.load
    ? [props.source?.key ?? props.resource, props.source?.operation, props.source ? undefined : props.load, props.namespace, optionParametersKey(source.parameters.value)]
    : []))
  return {
    staticKeys,
    context: (...extra: unknown[]): SelectionContext => ({ static: Boolean(props.data), pick: props.pick, keys: [...keys.value, ...extra] }),
    options: computed<readonly Option[]>(() => { const r = source.data.value ?? []; return 'data' in r ? r.data : r }),
    error: source.error, loading: source.loading, refresh: source.refresh,
  }
}

export function useOptionSelection<TModel, TContext extends SelectionContext>(
  model: Ref<TModel>,
  readContext: () => TContext,
  identify: (value: TModel, context: TContext) => readonly unknown[],
) {
  let prevContext = readContext()
  let prevIdentity = identify(model.value, prevContext)
  return {
    setModelValue(value: TModel) {
      const ctx = readContext(), id = identify(value, ctx)
      if (!sameKeys(identify(model.value, ctx), id)) { prevIdentity = id; model.value = value }
    },
    watchSelection(onChange: (event: { change: 'static' | 'stale' | 'model' | 'same'; initial: boolean; contextChanged: boolean; model: TModel }) => void) {
      let initial = true
      watch(() => ({ context: readContext(), value: model.value }), ({ context, value }) => {
        const modelChanged = !sameKeys(prevIdentity, identify(value, prevContext))
        const contextChanged = context.static !== prevContext.static || context.pick !== prevContext.pick || !sameKeys(prevContext.keys, context.keys)
        prevContext = context; prevIdentity = identify(value, context)
        const change = (initial || contextChanged) && context.static ? 'static' : modelChanged ? 'model' : contextChanged && hasOptionSelection(value) ? 'stale' : 'same'
        onChange({ change, initial, contextChanged, model: value })
        initial = false
      }, { immediate: true, deep: true })
    },
  }
}
