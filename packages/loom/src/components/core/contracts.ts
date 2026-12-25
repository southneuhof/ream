import type { CollectionLoadContext, CollectionMeta, CollectionResult, Load, RecordIdentity, RecordLoadContext, RecordResult, SubmitError } from '../../contracts'
import type { DetailDefinition, DetailFieldEntry } from '../../details'
import type { QueryNamespace, QueryValues } from '../../query/client'
import type { Source } from '../../resources/define'
import type { CollectionQueryOptions, TableColumnEntry, TableDefinition, TableFooterRow, TablePresentationOptions } from '../../tables'
export type { TableFooterCell, TableFooterRow } from '../../tables'

type Rec = Record<string, unknown>
type Ctx = Readonly<Rec>
type ReadOptions = { searchParameters?: Rec; resource?: string }
type CollectionSource<TRecord extends object = Rec, TQuery extends object = Rec> =
  | { data: TRecord[]; load?: never; source?: never }
  | { load: Load<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>; data?: never; source?: never }
  | { source: Source<CollectionLoadContext<TQuery>, CollectionResult<TRecord>, TQuery>; data?: never; load?: never }
type CollectionData<TRecord extends object, TQuery extends object> = CollectionSource<TRecord, TQuery> & ReadOptions & { meta?: CollectionMeta; query?: TQuery }

export type CollectionSourceOptions<TRecord extends object = Rec, TQuery extends object = Rec> =
  CollectionQueryOptions<TQuery> & CollectionData<TRecord, TQuery>
interface CollectionState<TRecord extends object, TQuery extends object> {
  records: TRecord[]; meta?: CollectionMeta; loading: boolean; error?: SubmitError; empty: boolean; query: TQuery
}
export interface CollectionSlotProps<TRecord extends object = Rec, TQuery extends object = Rec> extends CollectionState<TRecord, TQuery> {
  context?: unknown; refresh: () => Promise<void>; updateQuery: (patch: QueryValues) => void
  setQuery?: (patch: QueryValues) => void; replaceQuery?: (values: QueryValues) => void
}
interface TablePresentation<TRecord extends object, TQuery extends object, TContext extends object>
  extends TablePresentationOptions<TRecord, TQuery>, TableDefinition<TRecord, Readonly<Record<string, TableColumnEntry<TRecord, TContext>>>, TContext> {}
export type TableProps<TRecord extends object = Rec, TQuery extends object = Rec, TContext extends object = Ctx> =
  TablePresentation<TRecord, TQuery, TContext> & CollectionData<TRecord, TQuery>

export interface TreeRowContext {
  key: string; depth: number; parentKey: string | null; hasChildren: boolean; expanded: boolean; toggleExpanded: () => void
}
export interface TreeRowScope<TRecord extends object> { record: TRecord; index: number; tree: TreeRowContext }
export type SubtreeFooterRows<TRecord extends object> = (scope: TreeRowScope<TRecord>) => readonly TableFooterRow[] | undefined
export type TreePresentationOptions<TRecord extends object> = {
  rowKey: NonNullable<TablePresentationOptions<TRecord, object>['rowKey']>
  children?: Extract<keyof TRecord, string> | ((record: TRecord) => readonly TRecord[])
  treeColumn: string
  expandedKeys?: readonly string[]; defaultExpandedKeys?: readonly string[] | 'all'
  subtreeFooterRows?: SubtreeFooterRows<TRecord>
}
export type TreeTableProps<TRecord extends object = Rec, TQuery extends object = Rec, TContext extends object = Ctx> =
  Omit<TablePresentation<TRecord, TQuery, TContext>, 'reorderable' | 'rowKey'> & CollectionData<TRecord, TQuery> & TreePresentationOptions<TRecord>
export interface TableContentProps<TRecord extends object = Rec, TQuery extends object = Rec, TContext extends object = Ctx>
  extends TablePresentation<TRecord, TQuery, TContext>, CollectionState<TRecord, TQuery> {
  resultContext?: unknown; refresh?: () => Promise<void>; updateQuery?: (patch: QueryValues) => void
}
export interface RowReorderPayload<TRecord extends object = Rec> {
  rows: TRecord[]; oldIndex: number; newIndex: number; moved: TRecord; query: QueryValues
}

type DetailSource<TRecord extends object> =
  | { data: TRecord; load?: never; source?: never }
  | { load: Load<RecordLoadContext, RecordResult<TRecord>>; data?: never; source?: never }
  | { source: Source<RecordLoadContext, RecordResult<TRecord>>; data?: never; load?: never }
export type DetailProps<TRecord extends object = Rec, TContext extends object = Ctx> =
  DetailDefinition<TRecord, Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>, TContext> & DetailSource<TRecord> & ReadOptions & {
    recordIdentity?: (record: TRecord) => RecordIdentity; id?: RecordIdentity; namespace?: QueryNamespace
  }

export interface TableSlots<TRecord extends object, TQuery extends object, TRow = { record: TRecord; index: number }, TField = unknown> {
  collection?: (scope: CollectionSlotProps<TRecord, TQuery>) => unknown
  loading?: () => unknown; error?: (scope: { error?: SubmitError }) => unknown; empty?: () => unknown
  'row-prefix'?: (scope: TRow) => unknown; 'row-actions'?: (scope: TRow) => unknown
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
