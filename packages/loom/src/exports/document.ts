import type { ExportCell, ExportDocument } from '@southneuhof/spool'
import { displayFieldForRecord, formatDisplayValue, isPrimitiveArray, readDisplayValue, type ResolvedDisplayField } from '../display/resolveDisplay'
import type { ExportValueConfiguration, ListExportConfiguration } from './contracts'

type ResolvedExportField<TRecord extends object, TContext extends object> =
  ResolvedDisplayField<TRecord, TContext> & { xlsx?: ExportValueConfiguration<TRecord, TContext> }
interface ExportEntry<TRecord extends object, TContext extends object> {
  record: TRecord; field: ResolvedExportField<TRecord, TContext>; value: unknown; rawValue: unknown; mapped: boolean; context: TContext
}
export interface ViewExportSnapshot<TRecord extends object = object, TContext extends object = object> {
  document: ExportDocument; entries: readonly (readonly ExportEntry<TRecord, TContext>[])[]
  rows: readonly TRecord[]; record?: TRecord; context: TContext; config: object
}

const isBag = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype
const reportText = (v: unknown) => (typeof v === 'bigint' ? String(v) : JSON.stringify(v, (_, item: unknown) => (typeof item === 'bigint' ? String(item) : item)) ?? '')
const xlsxScalar = (v: unknown) => (v instanceof Date || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : undefined)

export function mergeReportConfiguration<T extends object>(source: T, patch?: object): T {
  const result = { ...source, ...patch }
  for (const key of ['labels', 'context', 'query', 'searchParameters']) {
    const base = Reflect.get(source, key)
    const override = patch && Reflect.get(patch, key)
    if (isBag(base) && isBag(override)) Reflect.set(result, key, { ...base, ...override })
  }
  return result
}

function cell<R extends object, C extends object>({ record, field, value, rawValue, context, mapped }: ExportEntry<R, C>): ExportCell {
  const { xlsx, class: className, align } = field
  const base = { numberFormat: xlsx?.numberFormat, hyperlink: xlsx?.hyperlink, class: className, align }
  const raw = field.format && !xlsx ? value : rawValue
  const typed = typeof xlsx?.value === 'function' ? xlsx.value({ record, context, value: raw }) : xlsx?.value
  if (typed !== undefined) return { ...base, value: typed }
  if (mapped && !(xlsx && field.renderer)) return { ...base, value: xlsxScalar(value) ?? null }
  if (field.renderer) return { ...base, text: typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : undefined }
  if (raw == null) return { ...base, value: null }
  if (isPrimitiveArray(raw)) return { ...base, value: raw.join(', ') }
  const scalar = xlsxScalar(raw)
  return scalar === undefined ? { ...base, value: reportText(raw) } : { ...base, value: scalar, text: String(value ?? '') }
}

export function createExportSnapshot<TRecord extends object, TContext extends object>(options: {
  kind: 'table' | 'fields'; title?: string; sheetName?: string
  mapValue?: ListExportConfiguration<TRecord, object, TContext>['mapValue']
  rows: readonly TRecord[]; fields: readonly ResolvedExportField<TRecord, TContext>[]; context: TContext; config: object
}): ViewExportSnapshot<TRecord, TContext> {
  const { rows, context, config, fields, mapValue, kind, title, sheetName } = options
  const entries = rows.map(record => fields.map(field => {
    const resolved = displayFieldForRecord(record, field, context)
    const sourceValue = readDisplayValue(record, resolved)
    const rawValue = mapValue ? mapValue({ record, field: resolved, value: sourceValue }) : sourceValue
    const value = mapValue
      ? (rawValue == null ? '' : xlsxScalar(rawValue) ?? (typeof rawValue === 'object' || typeof rawValue === 'bigint' ? reportText(rawValue) : rawValue))
      : formatDisplayValue(rawValue, resolved)
    return { record, mapped: Boolean(mapValue), field: resolved, context, rawValue, value }
  }))
  const document: ExportDocument = kind === 'table'
    ? { kind: 'table', title, sheetName, columns: fields.map(f => ({ id: f.key, label: f.label, class: f.headerClass })), rows: entries.map(row => ({ cells: Object.fromEntries(row.map(e => [e.field.key, cell(e)])) })) }
    : { kind: 'fields', title, sheetName, fields: (entries[0] ?? []).map(e => ({ id: e.field.key, label: e.field.label, ...cell(e) })) }
  return { document, entries, rows, record: kind === 'fields' ? rows[0] : undefined, context, config }
}
