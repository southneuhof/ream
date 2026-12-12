import type { CollectionLoadContext, CollectionResult, LabelDictionary, Load, MaybePromise, RecordIdentity, RecordLoadContext, RecordResult } from '../contracts'
import type { RawSchema } from '../schemas/contracts'
import type { ResolvedDisplayField } from '../display/resolveDisplay'
import type { Component } from 'vue'
import type { ExportStyles, XlsxValue, PageOrientation } from '@southneuhof/spool'
import type { TableColumn, TableColumnContext } from '../tables/contracts'
import type { DetailField, DetailFieldContext } from '../details/contracts'
import type { SourceGuard } from '../resources/sourceGuard'

export type ExportFormat = 'xlsx' | 'pdf'
export interface ExportDownloadOption<TQuery extends object = Record<string, unknown>> {
  label: string
  run(context: { query: TQuery; signal: AbortSignal }): MaybePromise<void>
}
export interface ExportOptions {
  component?: Component
  formats?: readonly ExportFormat[]
  filename?: string
  styles?: ExportStyles
  orientation?: PageOrientation
}
export interface ExportValueConfiguration<TRecord extends object, TContext extends object> {
  value?: XlsxValue | ((scope: { record: TRecord; context: TContext; value: unknown }) => XlsxValue)
  numberFormat?: string
  hyperlink?: string
}
export type ExportTableColumnEntry<TRecord extends object, TContext extends object> =
  | (TableColumn<TRecord, unknown, TContext> & { xlsx?: ExportValueConfiguration<TRecord, TContext> })
  | ((scope: TableColumnContext<TContext>) => TableColumn<TRecord, unknown, TContext> & { xlsx?: ExportValueConfiguration<TRecord, TContext> })
export type ExportDetailFieldEntry<TRecord extends object, TContext extends object> =
  | (DetailField<TRecord> & { xlsx?: ExportValueConfiguration<TRecord, TContext> })
  | ((scope: DetailFieldContext<TRecord, TContext>) => DetailField<TRecord> & { xlsx?: ExportValueConfiguration<TRecord, TContext> })
interface ExportSource<TRecord extends object, TContext extends object, TLoadContext> {
  labels?: LabelDictionary
  context?: TContext
  searchParameters?: Record<string, unknown>
  sourceGuard?: SourceGuard<TRecord, TLoadContext>
}

interface ListExportSource<TRecord extends object, TQuery extends object, TContext extends object> extends ExportSource<TRecord, TContext, CollectionLoadContext<TQuery>> {
  columns?: Readonly<Record<string, ExportTableColumnEntry<TRecord, TContext>>>
  data?: readonly TRecord[]
  load?: Load<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>
  query?: Partial<TQuery>
  querySchema?: RawSchema<object, TQuery>
  defaultPageSize?: number
}

interface DetailExportSource<TRecord extends object, TContext extends object> extends ExportSource<TRecord, TContext, RecordLoadContext> {
  fields?: Readonly<Record<string, ExportDetailFieldEntry<TRecord, TContext>>>
  data?: TRecord
  load?: Load<RecordLoadContext, RecordResult<TRecord>>
}

export interface ListExportConfiguration<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> extends Omit<ExportOptions, 'filename'> {
  permission?: string | null
  title?: string
  filename?: string | ((context: { query: TQuery }) => string)
  sheetName?: string
  pageSize?: number
  recordIdentity?: (record: TRecord) => RecordIdentity | bigint
  load?: Load<CollectionLoadContext<TQuery>, TRecord[] | CollectionResult<TRecord>>
  downloads?: readonly ExportDownloadOption<TQuery>[]
  mapValue?: (scope: { record: TRecord; field: ResolvedDisplayField<TRecord, TContext>; value: unknown }) => unknown
  table?: ListExportSource<TRecord, TQuery, TContext>
}

export interface DetailExportConfiguration<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> extends ExportOptions {
  permission?: string | null
  title?: string
  detail?: DetailExportSource<TRecord, TContext>
}

export interface ExportControls {
  readonly available: boolean
  readonly disabled: boolean
  readonly pending: boolean
  readonly error: Error | undefined
  readonly formats: readonly ExportFormat[]
  openPreview(): Promise<void>
  printPdf(): Promise<void>
  downloadXlsx(): Promise<void>
  runDownload(operation: (signal: AbortSignal) => MaybePromise<void>): Promise<void>
}
