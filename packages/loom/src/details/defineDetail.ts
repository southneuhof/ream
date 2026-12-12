import { snapshotDisplayEntries, type Configuration, type DisplayOptions } from '../display/contracts'
import type { LabelDictionary } from '../contracts/labels'
import type { RawSchema, RawSchemaOutput } from '../schemas/contracts'
import type { DetailDefinition, DetailField, DetailFieldEntry, DetailFieldsContext, DetailSection } from './contracts'

type InvalidField<TRecord extends object, TKey, TEntry> = TEntry extends unknown
  ? TEntry extends DetailField<TRecord> & DisplayOptions<TRecord, TKey, TEntry>
    ? Exclude<keyof TEntry, keyof DetailField> : TEntry
  : never

export function defineDetail<TSchema extends RawSchema<object, object>, const TFields extends object>(
  definition: {
    labels?: LabelDictionary
    sections?: readonly DetailSection<Extract<keyof TFields, string>>[]
    schema: TSchema
    fields: TFields & { [K in keyof TFields]: DetailFieldEntry<RawSchemaOutput<TSchema>, any> } & NoInfer<{
      [K in keyof TFields]: InvalidField<RawSchemaOutput<TSchema>, K, Configuration<TFields[K]>> extends never ? unknown : never
    }>
  },
): DetailDefinition<RawSchemaOutput<TSchema>, Readonly<TFields>, Extract<DetailFieldsContext<TFields>, object>> & { schema: TSchema }

export function defineDetail<TRecord extends object = Record<string, unknown>, TContext extends object = Record<string, unknown>>(
  definition: {
    schema?: never
    labels?: LabelDictionary
    sections?: readonly DetailSection[]
    fields: Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>
  },
): DetailDefinition<TRecord, Readonly<Record<string, DetailFieldEntry<TRecord, TContext>>>, TContext>
export function defineDetail(definition: {
  schema?: RawSchema<object, object>
  labels?: LabelDictionary
    sections?: readonly DetailSection[]
  fields: object
}): unknown {
  return {
    schema: definition.schema,
    fields: snapshotDisplayEntries(definition.fields),
    ...(definition.sections && { sections: definition.sections.map((section) => ({ ...section, fields: [...section.fields] })) }),
    ...(definition.labels && { labels: { ...definition.labels } }),
  }
}
