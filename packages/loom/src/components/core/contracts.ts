import type { CollectionLoadContext, Load, RecordIdentity, RecordLoadContext } from '../../contracts/load'
import type { RawSchema } from '../../schemas/contracts'
import type { CollectionMeta, CollectionResult, RecordResult, SubmitError } from '../../contracts/results'
import type { QueryNamespace, QueryValues } from '../../query/contracts'
import type { DetailDefinition, DetailFieldEntry } from '../../details/contracts'
import type { TableColumnEntry, TableDefinition, TableFooterRow } from '../../tables/contracts'
import type { Source } from '../../resources/source'
export type { TableFooterCell, TableFooterRow } from '../../tables/contracts'
import type { SourceGuard } from '../../resources/sourceGuard'

interface CollectionQueryOptions<TQuery extends object> {
  namespace?: QueryNamespace
  querySchema?: RawSchema<object, TQuery>
  pagination?: 'auto' | 'always' | false
  pageSizeOptions?: readonly number[]
  defaultPageSize?: number
  reorderable?: boolean
}

type CollectionSource<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>> =
  | { data: TRecord[]; load?: never; source?: never }
  | { load: Load<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>; data?: never; source?: never }
  | { source: Source<CollectionLoadContext<TQuery>, CollectionResult<TRecord>, TQuery>; data?: never; load?: never }

export type CollectionSourceOptions<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>> =
  CollectionQueryOptions<TQuery> & CollectionSource<TRecord, TQuery> & {
    meta?: CollectionMeta
    searchParameters?: Record<string, unknown>
    resource?: string
    query?: TQuery
    sourceGuard?: SourceGuard<TRecord, CollectionLoadContext<TQuery>>
  }

export interface CollectionSlotProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>> {
  records: TRecord[]
  meta?: CollectionMeta
  context?: unknown
  loading: boolean
  error?: SubmitError
  empty: boolean
  query: TQuery
  refresh: () => Promise<void>
  updateQuery: (patch: QueryValues) => void
  setQuery?: (patch: QueryValues) => void
  replaceQuery?: (values: QueryValues) => void
}

interface TablePresentationOptions<TRecord extends object, TQuery extends object, TContext extends object>
  extends CollectionQueryOptions<TQuery>, TableDefinition<TRecord, Readonly<Record<string, TableColumnEntry<TRecord, TContext>>>, TContext> {
  density?: 'comfortable' | 'compact'
  minColumnWidth?: number
  maxColumnWidth?: number
  visibleColumns?: readonly string[]
  columnSizing?: Readonly<Record<string, number>>
  rowKey?: string | ((record: TRecord) => string | number)
  footerRows?: readonly TableFooterRow[]
}

export type TableProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> =
  TablePresentationOptions<TRecord, TQuery, TContext> & CollectionSourceOptions<TRecord, TQuery>

export interface TreeRowContext {
  key: string
  depth: number
  parentKey: string | null
  hasChildren: boolean
  expanded: boolean
  toggleExpanded: () => void
}

export type TreePresentationOptions<TRecord extends object> = {
  rowKey: NonNullable<TablePresentationOptions<TRecord, object, object>['rowKey']>
  children: (record: TRecord) => readonly TRecord[]
  treeColumn: string
  expandedKeys?: readonly string[]
  defaultExpandedKeys?: readonly string[] | 'all'
  subtreeFooterRows?: SubtreeFooterRows<TRecord>
}

export interface TreeRowScope<TRecord extends object> {
  record: TRecord
  index: number
  tree: TreeRowContext
}

export type SubtreeFooterRows<TRecord extends object> = (scope: TreeRowScope<TRecord>) => readonly TableFooterRow[] | undefined

export type TreeTableProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> =
  Omit<TablePresentationOptions<TRecord, TQuery, TContext>, 'reorderable' | 'rowKey'> &
  Omit<CollectionQueryOptions<TQuery>, 'reorderable'> &
  CollectionSource<TRecord, TQuery> & {
    meta?: CollectionMeta
    searchParameters?: Record<string, unknown>
    resource?: string
    query?: TQuery
    sourceGuard?: SourceGuard<TRecord, CollectionLoadContext<TQuery>>
  } &
  TreePresentationOptions<TRecord>

export interface TableContentProps<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> extends TablePresentationOptions<TRecord, TQuery, TContext> {
  records: TRecord[]
  meta?: CollectionMeta
  resultContext?: unknown
  loading: boolean
  error?: SubmitError
  empty: boolean
  query: TQuery
  refresh?: () => Promise<void>
  updateQuery?: (patch: QueryValues) => void
}

export interface RowReorderPayload<TRecord extends object = Record<string, unknown>> {
  rows: TRecord[]
  oldIndex: number
  newIndex: number
  moved: TRecord
  query: QueryValues
}

type DetailSource<TRecord extends object> =
  | { data: TRecord; load?: never; source?: never }
  | { load: Load<RecordLoadContext, RecordResult<TRecord>>; data?: never; source?: never }
  | { source: Source<RecordLoadContext, RecordResult<TRecord>>; data?: never; load?: never }

export type DetailProps<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> =
  DetailDefinition<TRecord, Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>, TContext> & DetailSource<TRecord> & {
    sourceGuard?: SourceGuard<TRecord, RecordLoadContext>
    recordIdentity?: (record: TRecord) => RecordIdentity
    id?: RecordIdentity
    searchParameters?: Record<string, unknown>
    resource?: string
    namespace?: QueryNamespace
  }

export interface TableSlots<TRecord extends object, TQuery extends object, TRow = { record: TRecord; index: number }, TField = unknown> {
  collection?: (scope: CollectionSlotProps<TRecord, TQuery>) => unknown
  loading?: () => unknown
  error?: (scope: { error?: SubmitError }) => unknown
  empty?: () => unknown
  'row-prefix'?: (scope: TRow) => unknown
  'row-actions'?: (scope: TRow) => unknown
  'pagination-summary'?: (scope: { start: number; end: number; total?: number; query: QueryValues }) => unknown
  'page-size-control'?: (scope: { options: number[]; pageSize: number; setPageSize: (value: unknown) => void }) => unknown
  [name: `cell:${string}`]: (scope: TRow & { value: unknown; field: TField }) => unknown
}
export type TableEvents<TRecord extends object> = {
  (event: 'update:query', query: QueryValues): void
  (event: 'update:visibleColumns', columns: string[]): void
  (event: 'update:columnSizing', sizes: Record<string, number>): void
  (event: 'row-click', record: TRecord, index: number): void
  (event: 'row-reorder', payload: RowReorderPayload<TRecord>): void
}
export type TreeTableEvents<TRecord extends object> = TableEvents<TRecord> & {
  (event: 'update:expandedKeys', keys: string[]): void
}
