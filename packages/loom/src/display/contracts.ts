import type { DisplayRendererHasValue, DisplayRendererKey, DisplayRendererProps, DisplayRendererValue } from '../renderers/displayContracts'
import type { Label } from '../contracts/labels'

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

export type Configuration<T> = T extends (...args: never[]) => infer TConfig ? TConfig : T

type DisplayValue<TRecord, TKey, TEntry> = TEntry extends { read: (...args: never[]) => infer TValue }
  ? TValue : TKey extends keyof TRecord ? TRecord[TKey] : never

export type DisplayOptions<TRecord, TKey, TEntry> =
  (TKey extends keyof TRecord ? unknown : { read: (record: TRecord) => unknown }) &
  (TEntry extends { renderer: infer TRenderer extends DisplayRendererKey }
    ? DisplayRendererHasValue<TRenderer> extends true
      ? NonNullable<DisplayValue<TRecord, TKey, TEntry>> extends DisplayRendererValue<TRenderer> ? RendererOptions<TRenderer, TEntry> : never
      : RendererOptions<TRenderer, TEntry>
    : 'props' extends keyof TEntry ? never : unknown)

type UndefinedKeys<T> = { [K in keyof T]-?: T[K] extends undefined ? K : never }[keyof T]

type RendererOptions<TRenderer extends DisplayRendererKey, TEntry> = TEntry extends { props: infer TProps }
  ? { props: DisplayRendererProps<TRenderer> & Record<Exclude<keyof TProps, keyof DisplayRendererProps<TRenderer> | UndefinedKeys<TProps>>, never> }
  : {} extends DisplayRendererProps<TRenderer> ? unknown : { props: DisplayRendererProps<TRenderer> }

export function snapshotDisplayEntries<T extends object>(entries: T): Readonly<T> {
  return Object.fromEntries(Object.entries(entries).map(([key, entry]) => [key, typeof entry === 'function' ? entry : {
    ...entry,
    ...(entry.props && { props: { ...entry.props } }),
    ...(entry.cell && typeof entry.cell !== 'function' && {
      cell: { ...entry.cell, ...(entry.cell.props && { props: { ...entry.cell.props } }) },
    }),
  }])) as T
}
