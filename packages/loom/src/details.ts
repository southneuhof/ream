import type { CallbackScopeContext, ContextRequirements, LabelDictionary } from './contracts'
import type { DisplayField, DisplayRequirement, NeedsDisplayConfig } from './display/resolveDisplay'
import type { RawSchema, RawSchemaOutput } from './schemas'

export interface DetailFieldContext<TRecord extends object, TContext extends object = {}> {
  readonly record: TRecord
  readonly context: TContext
}

export interface DetailField<TRecord extends object = Record<string, unknown>, TValue = unknown> extends DisplayField<TRecord, TValue> {
  readonly emphasis?: 'strong' | 'muted'
}

export type DetailFieldResolver<TRecord extends object, TContext extends object = {}> =
  (scope: DetailFieldContext<TRecord, TContext>) => DetailField<TRecord>
export type DetailFieldEntry<TRecord extends object, TContext extends object = {}> =
  DetailField<TRecord> | DetailFieldResolver<TRecord, TContext>
export type CheckedDetailFieldEntry<TRecord extends object, K extends PropertyKey, TContext extends object = {}> =
  NeedsDisplayConfig<TRecord, K> extends true
    ? (DetailField<TRecord> & DisplayRequirement<TRecord>) | DetailFieldResolver<TRecord, TContext>
    : DetailFieldEntry<TRecord, TContext>
export type CheckedDetailFields<TRecord extends object, TContext extends object = {}> =
  { [K in keyof TRecord]?: CheckedDetailFieldEntry<TRecord, K, TContext> } & Record<string, DetailFieldEntry<TRecord, TContext>>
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

export function defineDetail<TSchema extends RawSchema<object, object>, const TFields extends object>(
  definition: { schema: TSchema; fields: TFields & CheckedDetailFields<RawSchemaOutput<TSchema>, any>; sections?: readonly DetailSection<Extract<keyof TFields, string>>[]; labels?: LabelDictionary },
): Omit<DetailDefinition<RawSchemaOutput<TSchema>, Readonly<TFields>, Extract<DetailFieldsContext<TFields>, object>>, 'schema'> & { readonly schema: TSchema }
export function defineDetail<TRecord extends object = Record<string, unknown>, TContext extends object = Record<string, unknown>>(
  definition: { schema?: never; fields: CheckedDetailFields<TRecord, TContext>; sections?: readonly DetailSection[]; labels?: LabelDictionary },
): DetailDefinition<TRecord, Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>, TContext>
export function defineDetail(definition: { schema?: RawSchema<object, object>; fields: object; sections?: readonly DetailSection[]; labels?: LabelDictionary }): unknown {
  return definition
}
