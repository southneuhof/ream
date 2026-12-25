import { computed, type Ref } from 'vue'
import type { RecordLoadContext, RecordResult, SubmitError } from '../../contracts'
import { useLoader } from '../../query/loader'
import { sourceScope } from '../../resources/define'
import type { DetailProps } from './contracts'
import { instanceIdentity, recordCacheKey } from './useCoreData'

export interface RecordReader<TRecord extends object> {
  readonly record: Ref<TRecord | undefined>; readonly loading: Ref<boolean>
  readonly error: Ref<SubmitError | undefined>; readonly empty: Ref<boolean>
  readonly refresh: () => Promise<void>
}

export function useRecord<TRecord extends object, TContext extends object = Readonly<Record<string, unknown>>>(
  sourceGetter: () => DetailProps<TRecord, TContext>,
): RecordReader<TRecord> {
  const source = computed(sourceGetter)
  const fallbackOwner = instanceIdentity('detail')
  const owner = computed(() => (source.value.data !== undefined ? fallbackOwner : source.value.resource ?? source.value.namespace ?? fallbackOwner))
  const searchParameters = computed(() => sourceScope(source.value.source, source.value.searchParameters))
  const loaded = useLoader<RecordLoadContext, RecordResult<TRecord>>({
    key: computed(() => recordCacheKey(owner.value, source.value.id, 'display', source.value.namespace, searchParameters.value, source.value.source)),
    context: computed(() => ({ id: source.value.id, searchParameters: searchParameters.value })),
    load: computed(() => (source.value.source ? source.value.source.load.bind(source.value.source) : source.value.load)),
    data: computed(() => source.value.data),
  })
  const record = computed(() => loaded.data.value)
  return {
    record, loading: loaded.loading, error: loaded.error,
    empty: computed(() => !loaded.loading.value && !loaded.error.value && record.value === undefined),
    refresh: async () => { if (source.value.data === undefined) await loaded.refresh() },
  }
}
