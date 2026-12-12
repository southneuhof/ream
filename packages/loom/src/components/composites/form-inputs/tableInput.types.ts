import type { FormRenderer } from '../../../renderers/formContracts'
import type { TableProps } from '../../core/contracts'
import type { FormDefinition, FormDraft } from '../../../forms/contracts'
import type { TableColumnEntry, TableDefinition } from '../../../tables/contracts'

export type TableInputTable<TRow extends object, TContext extends object = Readonly<Record<string, unknown>>> = Omit<
  TableDefinition<TRow, Readonly<Record<string, TableColumnEntry<NoInfer<TRow>, TContext>>>, TContext>,
  'columns'
> & {
  columns: Readonly<Record<string, TableColumnEntry<NoInfer<TRow>, TContext>>>
  data?: never
  load?: never
}

export type TableInputForm<TInput extends object, TRow extends object, TContext extends object = Readonly<Record<string, unknown>>> = FormDefinition<
  TInput,
  NoInfer<TRow>,
  unknown,
  Extract<keyof TInput, string>,
  TContext
> & {
  context?: TContext
  submit?: never
  load?: never
  modelValue?: never
}

type TableInputBase<TInput extends object, TRow extends object, TContext extends object> = {
  mode?: 'dialog'
  fields?: never
  createRow?: never
  addLabel?: string
  table: TableInputTable<TRow, TContext>
  disabled?: boolean
  field?: string
  label?: string
  helperMessage?: string
  error?: string
  required?: boolean
  context?: TContext
}

type TableInputEditor<TInput extends object, TRow extends object, TContext extends object> = {
  form: TableInputForm<TInput, TRow, TContext>
  toDraft: (row: TRow) => FormDraft<TInput>
} & TableInputReordering<TRow>

type TableInputReadOnly = {
  form?: never
  toDraft?: never
  reorderable?: false
  rowKey?: never
}

type TableInputReordering<TRow extends object> =
  | {
      reorderable: true
      rowKey: NonNullable<TableProps<TRow>['rowKey']>
    }
  | {
      reorderable?: false
      rowKey?: TableProps<TRow>['rowKey']
    }

export interface InlineArrayInputField {
  kind?: 'input'
  renderer: FormRenderer
  label: string
  props?: Readonly<Record<string, unknown>>
  required?: boolean
  visible?: boolean
  span?: number
}

export interface InlineArrayDisplayField<TRow extends object = Record<string, unknown>> {
  kind: 'display'
  label: string
  read?: (row: TRow, index: number) => unknown
  format?: (value: unknown, row: TRow, index: number) => string
  align?: 'start' | 'center' | 'end'
  visible?: boolean
  span?: number
}

export type InlineArrayField<TRow extends object = Record<string, unknown>> =
  | InlineArrayInputField
  | InlineArrayDisplayField<TRow>

export type InlineArrayFields<TRow extends object> =
  Partial<Record<Extract<keyof TRow, string>, InlineArrayField<TRow>>> &
  Record<string, InlineArrayField<TRow> | undefined>

type TableInputInline<TRow extends object, TContext extends object> = Omit<TableInputBase<TRow, TRow, TContext>, 'mode' | 'fields' | 'createRow' | 'table'> & {
  reorderable?: boolean
  rowKey?: TableProps<TRow>['rowKey']
  mode: 'inline'
  fields: InlineArrayFields<TRow> | ((row: TRow, index: number) => InlineArrayFields<TRow>)
  createRow: () => TRow
  table?: never
  form?: never
  toDraft?: never
}

export type TableInputCoreProps<TInput extends object, TRow extends object, TContext extends object = Readonly<Record<string, unknown>>> =
  | (TableInputBase<TInput, TRow, TContext> & (TableInputReadOnly | TableInputEditor<TInput, TRow, TContext>))
  | TableInputInline<TRow, TContext>

export type TableInputProps<TInput extends object, TRow extends object, TContext extends object = Readonly<Record<string, unknown>>> = TableInputCoreProps<TInput, TRow, TContext> & {
  modelValue?: TRow[]
}
