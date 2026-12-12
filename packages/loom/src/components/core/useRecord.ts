import { computed, type Ref } from 'vue'
import type { DetailProps } from './contracts'
import type { RecordLoadContext, RecordResult, SubmitError } from '../../contracts'
import { useLoader } from '../../query/loader'
import { sourceScope } from '../../resources/source'
import { recordCacheKey, instanceIdentity } from './useCoreData'

export interface RecordReader<TRecord extends object> {
  readonly record: Ref<TRecord | undefined>
  readonly loading: Ref<boolean>
  readonly error: Ref<SubmitError | undefined>
  readonly empty: Ref<boolean>
  readonly refresh: () => Promise<void>
}

export function useRecord<TRecord extends object, TContext extends object = Readonly<Record<string, unknown>>>(
  sourceGetter: () => DetailProps<TRecord, TContext>,
): RecordReader<TRecord> {
  const source = computed(sourceGetter)
  const fallbackOwner = instanceIdentity('detail')
  const owner = computed(() => source.value.data !== undefined
    ? fallbackOwner
    : source.value.resource ?? source.value.namespace ?? fallbackOwner)
  const searchParameters = computed(() => sourceScope(source.value.source, source.value.searchParameters))
  const loaded = useLoader<RecordLoadContext, RecordResult<TRecord>>({
    key: computed(() => recordCacheKey(owner.value, source.value.id, 'display', source.value.namespace, searchParameters.value, source.value.source)),
    context: computed(() => ({ id: source.value.id, searchParameters: searchParameters.value })),
    load: computed(() => {
      const current = source.value
      const { source: read, load } = current
      if (!read && !load) return undefined
      return async (context: RecordLoadContext) => {
        current.sourceGuard?.beforeLoad(context)
        const record = await (read ? read.load(context) : load!(context))
        if (record) current.sourceGuard?.record(record)
        return record
      }
    }),
    data: computed(() => source.value.data),
  })
  const record = computed(() => {
    const record = loaded.data.value
    if (record && source.value.data !== undefined) {
      source.value.sourceGuard?.beforeLoad({ id: source.value.id, searchParameters: searchParameters.value })
      source.value.sourceGuard?.record(record)
    }
    return record
  })
  const refresh = async () => {
    if (source.value.data === undefined) await loaded.refresh()
  }

  return {
    record,
    loading: loaded.loading,
    error: loaded.error,
    empty: computed(() => !loaded.loading.value && !loaded.error.value && record.value === undefined),
    refresh,
  }
}
