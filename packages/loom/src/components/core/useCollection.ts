import { computed, nextTick, watch, type Ref } from 'vue'
import type { CollectionLoadContext, CollectionMeta, CollectionResult, SubmitError } from '../../contracts'
import type { CollectionSourceOptions } from './contracts'
import type { QueryValues } from '../../query/contracts'
import { coerceQueryValues, useNamespacedQuery } from '../../query/namespace'
import { useLoader } from '../../query/loader'
import { collectionKey } from '../../query/keys'
import { instanceIdentity } from './useCoreData'
import { sourceScope } from '../../resources/source'
import { useCollectionQuery } from '../../query/collectionRequest'

export interface UseCollectionOptions {
  onUpdateQuery?: (query: QueryValues) => void
}

export interface CollectionReader<TRecord extends object, TQuery extends object> {
  readonly records: Ref<TRecord[]>
  readonly meta: Ref<CollectionMeta | undefined>
  readonly context: Ref<unknown>
  readonly loading: Ref<boolean>
  readonly error: Ref<SubmitError | undefined>
  readonly empty: Ref<boolean>
  readonly query: Ref<TQuery>
  readonly refresh: () => Promise<void>
  readonly updateQuery: (patch: QueryValues) => void
  replaceQuery: (values: QueryValues) => void
  resetQuery: () => void
}

export function useCollection<TRecord extends object, TQuery extends object>(
  sourceGetter: () => CollectionSourceOptions<TRecord, TQuery>,
  options: UseCollectionOptions = {},
): CollectionReader<TRecord, TQuery> {
  const source = computed(sourceGetter)
  const defaults = computed<QueryValues>(() => ({ page: 1, pageSize: source.value.defaultPageSize ?? 10 }))
  const controlled = () => source.value.query !== undefined
  const fallbackOwner = instanceIdentity('collection')
  const owner = computed(() => source.value.source?.key ?? source.value.resource ?? source.value.namespace ?? fallbackOwner)
  const searchParameters = computed(() => sourceScope(source.value.source, source.value.searchParameters))
  const namespace = () => source.value.namespace
  const queryState = useNamespacedQuery({ namespace: () => namespace() ?? 'collection', defaults })
  const queryValues = computed(() => controlled()
    ? coerceQueryValues(source.value.query as QueryValues, defaults.value)
    : queryState.values.value)
  let namespaceChange = false
  watch(() => namespace() ?? owner.value, () => {
    namespaceChange = true
    void nextTick().then(() => { namespaceChange = false })
  }, { flush: 'sync' })

  watch(queryState.values, (value) => {
    if (!controlled() && !namespaceChange) options.onUpdateQuery?.(value)
  }, { deep: true })

  const effectiveQuery = computed<QueryValues>(() => {
    const values = queryValues.value
    if (!source.value.reorderable) return values
    const { page: _page, pageSize: _pageSize, sort: _sort, order: _order, ...filters } = values
    return filters
  })
  const querySchema = () => source.value.source?.querySchema ?? source.value.querySchema
  const request = useCollectionQuery(effectiveQuery, querySchema, () => source.value.data === undefined)
  const load = computed(() => {
    const { source: read, load, sourceGuard } = source.value
    if (!read && !load) return undefined
    return async (context: CollectionLoadContext<TQuery>) => {
      sourceGuard?.beforeLoad(context)
      const result = await (read ? read.load(context) : load!(context))
      for (const record of result.data) sourceGuard?.record(record)
      return result
    }
  })
  const context = computed(() => ({ query: request.query.value ?? effectiveQuery.value as TQuery, searchParameters: searchParameters.value }))
  const loaded = useLoader<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>({
    key: computed(() => collectionKey({
      resource: owner.value, operation: source.value.source?.operation, namespace: source.value.source ? undefined : namespace(),
      searchParameters: searchParameters.value, query: request.query.value as QueryValues | undefined,
    })),
    context, load, enabled: () => request.query.value !== undefined,
    data: computed(() => source.value.data && { data: source.value.data, meta: source.value.meta }),
  })
  const loading = computed(() => request.pending.value || loaded.loading.value)
  const error = computed(() => request.error.value ?? loaded.error.value)
  const records = computed(() => {
    const records = loaded.data.value?.data ?? []
    if (source.value.data !== undefined) {
      source.value.sourceGuard?.beforeLoad(context.value)
      for (const record of records) source.value.sourceGuard?.record(record)
    }
    return records
  })

  function publishQuery(values: QueryValues): void {
    if (controlled()) options.onUpdateQuery?.(values)
    else queryState.replace(values)
  }

  return {
    records,
    meta: computed(() => loaded.data.value?.meta),
    context: computed(() => loaded.data.value?.context),
    loading,
    error,
    empty: computed(() => !loading.value && !error.value && !records.value.length),
    query: queryValues as Ref<TQuery>,
    refresh: async () => { if (source.value.data === undefined && request.query.value !== undefined) await loaded.refresh() },
    updateQuery: patch => publishQuery({ ...queryValues.value, ...patch }),
    replaceQuery: values => publishQuery(coerceQueryValues(values, defaults.value)),
    resetQuery: () => publishQuery(defaults.value),
  }
}

export function collectionContent<TRecord extends object, TQuery extends object, TProps extends CollectionSourceOptions<TRecord, TQuery>>(
  props: TProps, reader: CollectionReader<TRecord, TQuery>,
) {
  const { data, load, source, sourceGuard, resource, searchParameters, ...presentation } = props
  return {
    ...presentation, querySchema: source?.querySchema ?? presentation.querySchema, records: reader.records.value, resultContext: reader.context.value, meta: reader.meta.value,
    loading: reader.loading.value, error: reader.error.value, empty: reader.empty.value, query: reader.query.value,
    refresh: reader.refresh, updateQuery: reader.updateQuery,
  }
}
