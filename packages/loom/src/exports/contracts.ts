import type { Component } from 'vue'
import type { ExportStyles, PageOrientation, XlsxValue } from '@southneuhof/spool'
import type { CollectionLoadContext, CollectionResult, LabelDictionary, Load, MaybePromise, RecordIdentity, RecordLoadContext, RecordResult } from '../contracts'
import type { DetailField, DetailFieldContext } from '../details'
import type { ResolvedDisplayField } from '../display/resolveDisplay'
import type { RawSchema } from '../schemas'
import type { TableColumn, TableColumnContext } from '../tables'

export type ExportFormat = 'xlsx' | 'pdf'
export interface ExportDownloadOption<TQuery extends object = Record<string, unknown>> {
  label: string
  run(context: { query: TQuery; signal: AbortSignal }): MaybePromise<void>
}
export interface ExportOptions {
  component?: Component; formats?: readonly ExportFormat[]; filename?: string; styles?: ExportStyles; orientation?: PageOrientation
}
export interface ExportValueConfiguration<TRecord extends object, TContext extends object> {
  value?: XlsxValue | ((scope: { record: TRecord; context: TContext; value: unknown }) => XlsxValue)
  numberFormat?: string; hyperlink?: string
}
type WithXlsx<T, R extends object, C extends object> = T & { xlsx?: ExportValueConfiguration<R, C> }
type ExportEntry<T, S, R extends object, C extends object> = WithXlsx<T, R, C> | ((scope: S) => WithXlsx<T, R, C>)
export type ExportTableColumnEntry<TRecord extends object, TContext extends object> =
  ExportEntry<TableColumn<TRecord, unknown, TContext>, TableColumnContext<TContext>, TRecord, TContext>
export type ExportDetailFieldEntry<TRecord extends object, TContext extends object> =
  ExportEntry<DetailField<TRecord>, DetailFieldContext<TRecord, TContext>, TRecord, TContext>

interface ExportSource<TContext extends object> { labels?: LabelDictionary; context?: TContext; searchParameters?: Record<string, unknown> }
export interface ListExportConfiguration<TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> extends Omit<ExportOptions, 'filename'> {
  permission?: string | null; title?: string; sheetName?: string; pageSize?: number
  filename?: string | ((context: { query: TQuery }) => string)
  recordIdentity?: (record: TRecord) => RecordIdentity | bigint
  load?: Load<CollectionLoadContext<TQuery>, TRecord[] | CollectionResult<TRecord>>
  downloads?: readonly ExportDownloadOption<TQuery>[]
  mapValue?: (scope: { record: TRecord; field: ResolvedDisplayField<TRecord, TContext>; value: unknown }) => unknown
  table?: ExportSource<TContext> & {
    columns?: Readonly<Record<string, ExportTableColumnEntry<TRecord, TContext>>>
    data?: readonly TRecord[]; load?: Load<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>
    query?: Partial<TQuery>; querySchema?: RawSchema<object, TQuery>; defaultPageSize?: number
  }
}
export interface DetailExportConfiguration<TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>> extends ExportOptions {
  permission?: string | null; title?: string
  detail?: ExportSource<TContext> & {
    fields?: Readonly<Record<string, ExportDetailFieldEntry<TRecord, TContext>>>
    data?: TRecord; load?: Load<RecordLoadContext, RecordResult<TRecord>>
  }
}
export interface ExportControls {
  readonly available: boolean; readonly disabled: boolean; readonly pending: boolean
  readonly error: Error | undefined; readonly formats: readonly ExportFormat[]
  openPreview(): Promise<void>; printPdf(): Promise<void>; downloadXlsx(): Promise<void>
  runDownload(operation: (signal: AbortSignal) => MaybePromise<void>): Promise<void>
}
