import type { DisplayField } from '../display/contracts'
import type { LabelDictionary } from '../contracts/labels'
import type { RawSchema } from '../schemas/contracts'
import type { CallbackScopeContext, ContextRequirements } from '../contracts/contextRequirements'

export interface DetailFieldContext<TRecord extends object, TContext extends object = {}> {
  readonly record: TRecord
  readonly context: TContext
}

export interface DetailField<TRecord extends object = Record<string, unknown>, TValue = unknown> extends DisplayField<TRecord, TValue> {
  readonly emphasis?: 'strong' | 'muted'
}

export type DetailFieldResolver<
  TRecord extends object,
  TContext extends object = {},
> = (scope: DetailFieldContext<TRecord, TContext>) => DetailField<TRecord>

export type DetailFieldEntry<TRecord extends object, TContext extends object = {}> =
  | DetailField<TRecord>
  | DetailFieldResolver<TRecord, TContext>

export type DetailFieldsContext<TFields extends object> = ContextRequirements<{
  [TKey in keyof TFields]: CallbackScopeContext<Exclude<TFields[TKey], undefined>>
}[keyof TFields]>

export interface DetailSection<TKey extends string = string> {
  readonly title: string
  readonly description?: string
  readonly fields: readonly TKey[]
}

export interface DetailDefinition<
  TRecord extends object = Record<string, unknown>,
  TFields extends Readonly<Record<string, unknown>> = Readonly<Record<string, DetailFieldEntry<TRecord>>>,
  TContext extends object = Readonly<Record<string, unknown>>,
> {
  readonly schema?: RawSchema<object, TRecord>
  readonly fields: TFields
  readonly sections?: readonly DetailSection<Extract<keyof TFields, string>>[]
  readonly labels?: LabelDictionary
  readonly context?: TContext
}
