import type { CollectionSourceOptions } from '../components/core/contracts'
import type { CollectionResult, RecordIdentity } from '../contracts'
import { normalizeQueryFilters, stableValue } from '../query/client'
import { parseCollectionQuery } from '../query/loader'

export interface ExportCollection<TRecord extends object, TQuery extends object>
  extends Pick<CollectionSourceOptions<TRecord, TQuery>, 'load' | 'querySchema' | 'searchParameters'> {
  data?: readonly TRecord[]; firstPage?: CollectionResult<TRecord>; query: TQuery; signal?: AbortSignal
  pageSize?: number; recordIdentity?: (record: TRecord) => RecordIdentity | bigint; identityKey?: string
}

const fingerprint = (value: unknown) => JSON.stringify(stableValue(value), (_, item: unknown) =>
  typeof item === 'bigint' || typeof item === 'string' ? `${typeof item}:${item}` : item)

export async function collectExportRows<TRecord extends object, TQuery extends object>(source: ExportCollection<TRecord, TQuery>): Promise<TRecord[]> {
  const { data, load, signal, recordIdentity, identityKey, firstPage } = source
  signal?.throwIfAborted()
  if (data) return [...data]
  if (!load) throw new Error('[loom] Export has no collection source.')
  const searchParameters = normalizeQueryFilters(source.searchParameters ?? {})
  const pageSize = source.pageSize ?? 200
  const complete = firstPage && (firstPage.meta?.page ?? 1) === 1 && firstPage.meta?.total !== undefined && firstPage.data.length >= firstPage.meta.total ? firstPage : undefined
  const identify = recordIdentity ?? (identityKey === undefined ? undefined : (r: TRecord) => Reflect.get(r, identityKey))
  const rows: TRecord[] = []
  const seen = new Set<string>()
  for (let page = 1; page <= 10_000; page++) {
    signal?.throwIfAborted()
    const query = await parseCollectionQuery<TQuery>({ ...source.query, pageSize, page }, source.querySchema)
    signal?.throwIfAborted()
    const { data: batch, meta } = (page === 1 && complete) || await load({ query, searchParameters, signal })
    signal?.throwIfAborted()
    const { total, totalPage, page: reportedPage } = meta ?? {}
    if (batch.length) {
      if (reportedPage !== undefined && reportedPage !== page) throw new Error('[loom] Export loader returned an unexpected page.')
      const keys = identify ? [...new Set(batch.map(record => {
        const value: unknown = identify(record)
        if (recordIdentity || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return fingerprint(value)
        throw new Error('[loom] Export record has an invalid identity.')
      }))] : [JSON.stringify(batch.map(fingerprint).sort())]
      const overlaps = keys.filter(key => seen.has(key)).length
      if (overlaps) throw new Error(overlaps === keys.length ? '[loom] Export loader repeated a page.' : '[loom] Export loader returned records from an earlier page.')
      keys.forEach(key => seen.add(key))
      rows.push(...batch)
    }
    const ended = !batch.length || (totalPage !== undefined && page >= totalPage)
    if ((!batch.length && totalPage !== undefined && page < totalPage) || (ended && total !== undefined && rows.length < total)) throw new Error('[loom] Export collection is incomplete.')
    if (ended || (total !== undefined && rows.length >= total) || (totalPage === undefined && total === undefined && batch.length < pageSize)) return rows
  }
  throw new Error('[loom] Export stopped at the page safety limit.')
}
