import type { VNodeChild } from 'vue'
import type { CallbackScopeContext, ContextRequirements, LabelDictionary } from './contracts'
import type { DisplayField, DisplayRequirement, DisplayValueConfiguration, NeedsDisplayConfig } from './display/resolveDisplay'
import type { QueryNamespace } from './query/client'
import type { RawSchema, RawSchemaOutput } from './schemas'

export interface TableColumnContext<TContext extends object = {}> { readonly context: TContext }
export type TableColumnContextValue<TEntry> = CallbackScopeContext<TEntry>
type TableColumnCellContextValue<TEntry> = (TEntry extends (...args: never[]) => unknown ? ReturnType<TEntry> : TEntry) extends { readonly cell: infer TCell }
  ? CallbackScopeContext<TCell> : never

export type TableColumnCell<TRecord extends object, TContext extends object = {}> =
  | DisplayValueConfiguration<TRecord>
  | ((scope: { readonly record: TRecord; readonly context: TContext }) => DisplayValueConfiguration<TRecord>)

type TableColumnMetadata<TRecord extends object> = {
  readonly label?: DisplayField<TRecord>['label']
  readonly sortable?: boolean
  readonly sortKey?: Extract<keyof TRecord, string>
  readonly align?: 'start' | 'center' | 'end'
  readonly class?: string
  readonly headerClass?: string
}

export type TableColumn<TRecord extends object = Record<string, unknown>, TValue = unknown, TContext extends object = {}> =
  | (TableColumnMetadata<TRecord> & DisplayField<TRecord, TValue> & { readonly cell?: never })
  | (TableColumnMetadata<TRecord> & { readonly cell: TableColumnCell<TRecord, TContext>; readonly read?: never; readonly renderer?: never; readonly props?: never; readonly format?: never })

export type TableColumnResolver<TRecord extends object, TContext extends object = {}> =
  (scope: TableColumnContext<TContext>) => TableColumn<TRecord, unknown, TContext>
export type TableColumnEntry<TRecord extends object, TContext extends object = {}> =
  TableColumn<TRecord, unknown, TContext> | TableColumnResolver<TRecord, TContext>
export type CheckedTableColumnEntry<TRecord extends object, K extends PropertyKey, TContext extends object = {}> =
  NeedsDisplayConfig<TRecord, K> extends true
    ? (TableColumn<TRecord, unknown, TContext> & (DisplayRequirement<TRecord> | { readonly cell: TableColumnCell<TRecord, TContext> })) | TableColumnResolver<TRecord, TContext>
    : TableColumnEntry<TRecord, TContext>
export type CheckedTableColumns<TRecord extends object, TContext extends object = {}> =
  { [K in keyof TRecord]?: CheckedTableColumnEntry<TRecord, K, TContext> } & Record<string, TableColumnEntry<TRecord, TContext>>

export type TableColumnsContext<TColumns extends object> = ContextRequirements<{
  [TKey in keyof TColumns]: TableColumnContextValue<Exclude<TColumns[TKey], undefined>> | TableColumnCellContextValue<Exclude<TColumns[TKey], undefined>>
}[keyof TColumns]>

export interface TableDefinition<
  TRecord extends object = Record<string, unknown>,
  TColumns extends Readonly<Record<string, unknown>> = Readonly<Record<string, TableColumnEntry<TRecord>>>,
  TContext extends object = Readonly<Record<string, unknown>>,
> {
  readonly schema?: RawSchema<object, TRecord>
  readonly columns: TColumns
  readonly labels?: LabelDictionary
  readonly context?: TContext
}

export interface TableFooterCell {
  text?: string | number
  render?: () => VNodeChild
  colSpan?: number
  align?: 'start' | 'center' | 'end'
  class?: string
}

export type TableFooterRow<TColumnKey extends string = string> = { key: string | number; class?: string } & (
  | { cells: Readonly<Partial<Record<TColumnKey, TableFooterCell>>>; fullWidth?: never }
  | { cells?: never; fullWidth: Omit<TableFooterCell, 'colSpan'> }
)

export interface CollectionQueryOptions<TQuery extends object> {
  namespace?: QueryNamespace
  querySchema?: RawSchema<object, TQuery>
  pagination?: 'auto' | 'always' | false
  pageSizeOptions?: readonly number[]
  defaultPageSize?: number
  reorderable?: boolean
}

export type TableFooterRows<TRecord extends object = Record<string, unknown>> =
  | readonly TableFooterRow[]
  | ((scope: { readonly records: readonly TRecord[]; readonly context?: unknown }) => readonly TableFooterRow[] | undefined)

export interface TablePresentationOptions<TRecord extends object, TQuery extends object> extends CollectionQueryOptions<TQuery> {
  density?: 'comfortable' | 'compact'
  minColumnWidth?: number
  maxColumnWidth?: number
  visibleColumns?: readonly string[]
  columnSizing?: Readonly<Record<string, number>>
  rowKey?: string | ((record: TRecord) => string | number)
  footerRows?: TableFooterRows<TRecord>
}

export function defineTable<TSchema extends RawSchema<object, object>, const TColumns extends object>(
  definition: { schema: TSchema; columns: TColumns & CheckedTableColumns<RawSchemaOutput<TSchema>, any>; labels?: LabelDictionary },
): Omit<TableDefinition<RawSchemaOutput<TSchema>, Readonly<TColumns>, Extract<TableColumnsContext<TColumns>, object>>, 'schema'> & { readonly schema: TSchema }
export function defineTable<TRecord extends object = Record<string, unknown>, TContext extends object = Record<string, unknown>>(
  definition: { schema?: never; columns: CheckedTableColumns<TRecord, TContext>; labels?: LabelDictionary },
): TableDefinition<TRecord, Readonly<Record<string, TableColumnEntry<TRecord, TContext>>>, TContext>
export function defineTable(definition: { schema?: RawSchema<object, object>; columns: object; labels?: LabelDictionary }): unknown {
  return definition
}
