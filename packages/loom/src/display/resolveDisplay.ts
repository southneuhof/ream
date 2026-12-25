import { useDisplayFormatters, type DisplayFormatters } from './formatters'
import type { DetailFieldEntry } from '../details'
import { resolveLabel, type Label, type LabelDictionary } from '../contracts'
import type { DisplayRendererKey, DisplayRendererProps } from '../renderers/displayContracts'
import type { TableColumnCell, TableColumnEntry } from '../tables'

export type DisplayablePrimitive = string | number | boolean | null | undefined
export type DisplayableValue = DisplayablePrimitive | readonly (string | number | boolean)[]

export type NeedsDisplayConfig<TRecord extends object, K extends PropertyKey> =
  string extends keyof TRecord
    ? false
    : K extends keyof TRecord
      ? [Exclude<TRecord[K], null | undefined>] extends [never]
        ? false
        : Exclude<TRecord[K], null | undefined> extends string | number | boolean | readonly (string | number | boolean)[]
          ? false
          : true
      : false

export type DisplayRequirement<TRecord extends object> =
  | { readonly renderer: DisplayRendererKey }
  | { readonly format: string }
  | { readonly read: (record: TRecord) => DisplayableValue }

export type HasSharedDisplay<TField> =
  TField extends { readonly display: infer TDisplay }
    ? [TDisplay] extends [undefined]
      ? false
      : Extract<keyof NonNullable<TDisplay>, 'renderer' | 'format' | 'read'> extends never
        ? false
        : true
    : false

export function isPrimitiveArray(value: unknown): value is readonly (string | number | boolean)[] {
  return Array.isArray(value) && value.every((item) => ['string', 'number', 'boolean'].includes(typeof item))
}

export interface DisplayField<TRecord extends object = Record<string, unknown>, TValue = unknown, TRenderer extends DisplayRendererKey = DisplayRendererKey> {
  readonly label?: Label
  readonly read?: (record: TRecord) => TValue
  readonly renderer?: TRenderer
  readonly props?: DisplayRendererProps<TRenderer>
  readonly format?: string
}

export type DisplayValueConfiguration<TRecord extends object = Record<string, unknown>, TValue = unknown, TRenderer extends DisplayRendererKey = DisplayRendererKey> =
  | Omit<DisplayField<TRecord, TValue, never>, 'label'>
  | (TRenderer extends DisplayRendererKey ? Omit<DisplayField<TRecord, TValue, TRenderer>, 'label'> : never)

export function groupSections<T>(
  entries: readonly T[], keyOf: (entry: T) => string,
  sections?: readonly { title: string; description?: string; fields: readonly string[] }[],
) {
  const groups: { key: string; title?: string; description?: string; entries: readonly T[] }[] = []
  if (!sections?.length) return groups.concat({ key: 'default', entries })
  const remaining = new Map(entries.map((entry) => [keyOf(entry), entry]))
  for (const [index, section] of sections.entries()) {
    const members = section.fields.flatMap((key) => {
      const entry = remaining.get(key)
      remaining.delete(key)
      return entry === undefined ? [] : [entry]
    })
    if (members.length) groups.push({ key: `section-${index}`, title: section.title, description: section.description, entries: members })
  }
  if (remaining.size) groups.push({ key: 'section-remaining', entries: [...remaining.values()] })
  return groups
}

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
  const resolved = { ...base, ...configured, props: { ...(configured.props as Record<string, unknown> | undefined) } }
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
  if (dateNeedsFormat || !field.renderer && value != null && !['string', 'number', 'boolean'].includes(typeof value) && !isPrimitiveArray(value)) {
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
