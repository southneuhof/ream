import { useDisplayFormatters, type DisplayFormatters } from './formatters'
import type { DetailFieldEntry } from '../details/contracts'
import type { DisplayField } from './contracts'
import { resolveLabel, type LabelDictionary } from '../contracts/labels'
import type { TableColumnCell, TableColumnEntry } from '../tables/contracts'

export interface ResolvedDisplayField<TRecord extends object = Record<string, unknown>, TContext extends object = {}> extends Omit<DisplayField<TRecord>, 'props'> {
  readonly formatters?: DisplayFormatters
  readonly key: string
  readonly label: string
  readonly props: Readonly<Record<string, unknown>>
  readonly surface: 'table' | 'detail'
  readonly cell?: TableColumnCell<TRecord, TContext>
  readonly sortable?: boolean
  readonly sortKey?: string
  readonly align?: 'start' | 'center' | 'end'
  readonly class?: string
  readonly headerClass?: string
  readonly emphasis?: 'strong' | 'muted'
}

type DisplaySource<TRecord extends object, TContext extends object> = {
  formatters?: DisplayFormatters
  labels?: LabelDictionary
  context?: TContext
  recordKeys?: readonly string[]
  queryKeys?: readonly string[]
  querySortKeys?: readonly string[]
} & (
  | { surface: 'table'; entries: Readonly<Record<string, TableColumnEntry<TRecord, TContext>>> }
  | { surface: 'detail'; entries: Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>; record?: TRecord }
)

export function resolveDisplayFields<TRecord extends object, TContext extends object = {}>(source: DisplaySource<TRecord, TContext>): ResolvedDisplayField<TRecord, TContext>[] {
  const { surface, labels, queryKeys, querySortKeys, recordKeys } = source
  const formatters = source.formatters ?? useDisplayFormatters()
  const context = source.context ?? {} as TContext
  return Object.entries(source.entries).map(([key, configure]) => {
    const entry = typeof configure === 'function' ? configure({ context, record: (source.surface === 'detail' ? source.record : undefined) as TRecord }) : configure
    const field: ResolvedDisplayField<TRecord, TContext> = {
      ...entry, key, surface, formatters, label: resolveLabel(key, entry.label, labels), props: { ...entry.props },
    }
    if (surface === 'table' && field.sortable) {
      const sortKey = field.sortKey ?? key
      const expected = queryKeys && !queryKeys.includes('sort') ? 'a bound query schema with a sort key'
        : querySortKeys && !querySortKeys.includes(sortKey) ? 'a key in the bound query schema'
          : recordKeys && !recordKeys.includes(sortKey) ? 'a key in the record schema' : undefined
      if (expected) throw new Error(`[loom][SURFACE_OPTION_INVALID] Table column "${key}" member "sortKey" must be ${expected}.`)
    }
    checkFormatter(field)
    return field
  })
}

export function displayFieldForRecord<TRecord extends object, TContext extends object = {}>(
  record: TRecord, field: ResolvedDisplayField<TRecord, TContext>, context: TContext = {} as TContext,
): ResolvedDisplayField<TRecord, TContext> {
  if (!field.cell) return field
  const { cell, ...base } = field
  const configured = typeof cell === 'function' ? cell({ record, context }) : cell
  const resolved = { ...base, ...configured, props: { ...configured.props } }
  checkFormatter(resolved)
  return resolved
}

function checkFormatter(field: Pick<ResolvedDisplayField, 'surface' | 'key' | 'format' | 'formatters'>): void {
  if (field.format !== undefined && !(field.formatters ?? useDisplayFormatters()).has(field.format)) {
    const owner = field.surface === 'table' ? 'Table column' : 'Detail field'
    throw new Error(`[loom][SURFACE_OPTION_INVALID] ${owner} "${field.key}" member "format" must be a configured formatter; received "${field.format}".`)
  }
}

export function readDisplayValue<TRecord extends object, TContext extends object = {}>(record: TRecord, field: ResolvedDisplayField<TRecord, TContext>): unknown {
  return field.read ? field.read(record) : Reflect.get(record, field.key)
}

export function formatDisplayValue<TRecord extends object, TContext extends object>(rawValue: unknown, field: ResolvedDisplayField<TRecord, TContext>): unknown {
  const value = field.format && rawValue != null ? (field.formatters ?? useDisplayFormatters()).format(field.format, rawValue) : rawValue
  const dateNeedsFormat = value instanceof Date && !field.format
  if (dateNeedsFormat || !field.renderer && value != null && !['string', 'number', 'boolean'].includes(typeof value)) {
    const owner = field.surface === 'table' ? 'Table column' : 'Detail field'
    const type = value instanceof Date ? 'a Date' : Array.isArray(value) ? 'an array' : typeof value === 'object' ? 'an object' : typeof value
    const expected = dateNeedsFormat ? 'an explicit date format' : 'a renderer or displayable text from the accessor or formatter'
    throw new Error(`[loom][DISPLAY_VALUE_INVALID] ${owner} "${field.key}" produced ${type}; expected ${expected}.`)
  }
  return value
}

export function resolveDisplayValue<TRecord extends object, TContext extends object = {}>(record: TRecord, field: ResolvedDisplayField<TRecord, TContext>, context?: TContext): unknown {
  const display = displayFieldForRecord(record, field, context)
  return formatDisplayValue(readDisplayValue(record, display), display)
}
