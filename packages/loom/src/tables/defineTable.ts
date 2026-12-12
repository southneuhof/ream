import { snapshotDisplayEntries, type Configuration, type DisplayOptions, type DisplayValueConfiguration } from '../display/contracts'
import type { LabelDictionary } from '../contracts/labels'
import type { RawSchema, RawSchemaOutput } from '../schemas/contracts'
import type { TableColumn, TableColumnEntry, TableColumnsContext, TableDefinition } from './contracts'

type InvalidCell<TRecord extends object, TKey, TCell> = TCell extends unknown
  ? TCell extends DisplayValueConfiguration<TRecord> & DisplayOptions<TRecord, TKey, TCell>
    ? Exclude<keyof TCell, keyof DisplayValueConfiguration> : TCell
  : never

type InvalidSort<TRecord, TKey, TColumn> = TColumn extends { sortable?: infer TSortable }
  ? true extends TSortable
    ? TColumn extends { sortKey: keyof TRecord } ? never
      : TColumn extends { read: unknown } ? TColumn : TKey extends keyof TRecord ? never : TColumn
    : never
  : never

type InvalidColumn<TRecord extends object, TKey, TColumn> = TColumn extends TableColumn<TRecord, unknown, any>
  ? Exclude<keyof TColumn, keyof TableColumn> |
    InvalidSort<TRecord, TKey, TColumn> |
    (TColumn extends { cell: infer TCell }
      ? InvalidCell<TRecord, TKey, Configuration<TCell>>
      : TColumn extends DisplayOptions<TRecord, TKey, TColumn> ? never : TColumn)
  : TColumn

export function defineTable<TSchema extends RawSchema<object, object>, const TColumns extends object>(
  definition: {
    labels?: LabelDictionary
    schema: TSchema & (string extends keyof RawSchemaOutput<TSchema> ? never : unknown)
    columns: TColumns & { [K in keyof TColumns]: TableColumnEntry<RawSchemaOutput<TSchema>, any> } & NoInfer<{
      [K in keyof TColumns]: InvalidColumn<RawSchemaOutput<TSchema>, K, Configuration<TColumns[K]>> extends never ? unknown : never
    }>
  },
): TableDefinition<RawSchemaOutput<TSchema>, Readonly<TColumns>, Extract<TableColumnsContext<TColumns>, object>> & { schema: TSchema }

export function defineTable<TRecord extends object = Record<string, unknown>, TContext extends object = Record<string, unknown>>(
  definition: {
    schema?: never
    labels?: LabelDictionary
    columns: Readonly<Record<string, TableColumnEntry<TRecord, TContext>>>
  },
): TableDefinition<TRecord, Readonly<Record<string, TableColumnEntry<TRecord, TContext>>>, TContext>
export function defineTable(definition: {
  schema?: RawSchema<object, object>
  labels?: LabelDictionary
  columns: object
}): unknown {
  return {
    schema: definition.schema,
    columns: snapshotDisplayEntries(definition.columns),
    ...(definition.labels && { labels: { ...definition.labels } }),
  }
}
