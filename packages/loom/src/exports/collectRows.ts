import { stableValue } from '../query/keys'
import { parseCollectionQuery } from '../query/collectionRequest'
import { sourceScope } from '../resources/source'
import type { CollectionResult, RecordIdentity } from '../contracts'
import type { CollectionSourceOptions } from '../components/core/contracts'

export interface ExportCollection<TRecord extends object, TQuery extends object>
  extends Pick<CollectionSourceOptions<TRecord, TQuery>, 'load' | 'source' | 'sourceGuard' | 'querySchema' | 'searchParameters'> {
  data?: readonly TRecord[]
  firstPage?: CollectionResult<TRecord>
  query: TQuery
  signal?: AbortSignal
  pageSize?: number
  recordIdentity?: (record: TRecord) => RecordIdentity | bigint
  identityKey?: string
}

function fingerprint(value: unknown): string {
  return JSON.stringify(stableValue(value), (_, item: unknown) =>
    typeof item === 'bigint' || typeof item === 'string' ? `${typeof item}:${item}` : item)

}

export async function collectExportRows<TRecord extends object, TQuery extends object>(source: ExportCollection<TRecord, TQuery>): Promise<TRecord[]> {
  const { data, load, signal, sourceGuard, recordIdentity, identityKey } = source
  const searchParameters = sourceScope(source.source, source.searchParameters)
  signal?.throwIfAborted()
  if (data) {
    sourceGuard?.beforeLoad({ query: source.query, searchParameters, signal })
    for (const record of data) sourceGuard?.record(record)
    return [...data]
  }
  if (!load && !source.source) throw new Error('[loom] Export has no collection source.')
  const pageSize = source.pageSize ?? 200
  const query = { ...source.query, pageSize }
  const { firstPage } = source
  const complete = firstPage && (firstPage.meta?.page ?? 1) === 1
    && firstPage.meta?.total !== undefined && firstPage.data.length >= firstPage.meta.total ? firstPage : undefined
  const rows: TRecord[] = []
  const identify = recordIdentity ?? (identityKey === undefined ? undefined : (record: TRecord) => Reflect.get(record, identityKey))
  const seen = new Set<string>()
  function identity(record: TRecord): string {
    const value: unknown = identify?.(record)
    if (recordIdentity || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return fingerprint(value)
    throw new Error('[loom] Export record has an invalid identity.')
  }
  for (let page = 1; page <= 10_000; page++) {
    signal?.throwIfAborted()
    const pageQuery = await parseCollectionQuery<TQuery>({ ...query, page }, source.source?.querySchema ?? source.querySchema)
    signal?.throwIfAborted()
    const context = { query: pageQuery, searchParameters, signal }
    sourceGuard?.beforeLoad(context)
    const { data: batch, meta } = (page === 1 && complete) || await (source.source ? source.source.load(context) : load!(context))
    signal?.throwIfAborted()
    for (const record of batch) sourceGuard?.record(record)
    const { total, totalPage, page: reportedPage } = meta ?? {}
    if (batch.length) {
      if (reportedPage !== undefined && reportedPage !== page) throw new Error('[loom] Export loader returned an unexpected page.')
      const keys = identify ? [...new Set(batch.map(identity))] : [JSON.stringify(batch.map(fingerprint).sort())]
      const overlaps = keys.filter(key => seen.has(key)).length
      if (overlaps) throw new Error(overlaps === keys.length
        ? '[loom] Export loader repeated a page.' : '[loom] Export loader returned records from an earlier page.')
      for (const key of keys) seen.add(key)
      rows.push(...batch)
    }
    if ((!batch.length && totalPage !== undefined && page < totalPage)
      || ((!batch.length || (totalPage !== undefined && page >= totalPage)) && total !== undefined && rows.length < total)) {
      throw new Error('[loom] Export collection is incomplete.')
    }
    if (!batch.length || (totalPage !== undefined && page >= totalPage)
      || (total !== undefined && rows.length >= total)
      || (totalPage === undefined && total === undefined && batch.length < pageSize)) return rows
  }
  throw new Error('[loom] Export stopped at the page safety limit.')
}
