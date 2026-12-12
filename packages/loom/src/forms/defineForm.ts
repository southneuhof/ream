import { markRaw, toRaw } from 'vue'
import type { BoundFormInput, BoundFormInputResolver, FormDefinition, FormFieldResolver, FormFieldsContext, FormInput, FormSection } from './contracts'
import type { RawSchema, RawSchemaInput, RawSchemaOutput } from '../schemas/contracts'
import type { ConfiguredFormModel, FormModelOptions, FormPropOptions, FormRenderer } from '../renderers/formContracts'
import type { Configuration } from '../display/contracts'

type FieldProps<T> = T extends { props: infer TProps } ? TProps : {}
type Context<T extends object> = [FormFieldsContext<T>] extends [never] ? {} : Extract<FormFieldsContext<T>, object>

type InvalidInline<TEntry> = TEntry extends { props: { mode: 'inline'; createRow: () => infer TRow extends object; fields: infer TFields } }
  ? { [K in keyof Configuration<TFields>]: Configuration<TFields>[K] extends { kind: 'display' } ? never
      : InvalidInput<TRow, K, Omit<Configuration<TFields>[K], 'kind' | 'required'>> }[keyof Configuration<TFields>]
  : never

type InvalidWrite<Keys extends readonly PropertyKey[], Patch> = number extends Keys['length'] ? never
  : Patch extends Record<Keys[number], unknown> ? Exclude<keyof Patch, Keys[number]> : Keys[number]
type WrittenKeys<K, Entry> = Configuration<Entry> extends { binding: { keys: infer Keys extends readonly PropertyKey[] } }
  ? number extends Keys['length'] ? never : Keys[number] : K

type InvalidInput<TInput extends object, TKey, TEntry> = TEntry extends { renderer: infer TRenderer extends FormRenderer }
  ? TEntry extends { binding: { keys: infer TKeys extends readonly (keyof TInput)[]; write: (...args: never[]) => infer TPatch } }
    ? InvalidWrite<TKeys, TPatch> | InvalidOptions<TInput, ConfiguredFormModel<TRenderer, FieldProps<TEntry>>, TRenderer, Omit<TEntry, 'binding'>>
    : TKey extends keyof TInput ? InvalidOptions<TInput, TInput[TKey], TRenderer, TEntry> : TEntry
  : TEntry

type InvalidOptions<TInput extends object, TValue, TRenderer extends FormRenderer, TEntry> =
  TEntry extends FormInput<TInput, TValue, TRenderer, any> &
    FormModelOptions<TRenderer, FieldProps<TEntry>, TValue> &
    FormPropOptions<TRenderer, FieldProps<TEntry>, any>
    ? Exclude<keyof TEntry, keyof FormInput<TInput, TValue, TRenderer, any>> |
      ('required' extends keyof FieldProps<TEntry> ? TEntry : InvalidInline<TEntry>)
    : TEntry

type FieldArguments<TInput extends object, TFields extends object> = {
  [K in keyof TInput]?: FormInput<TInput, TInput[K], FormRenderer, any> | FormFieldResolver<TInput, TInput[K], FormRenderer, any>
} & {
  [K in Exclude<keyof TFields, keyof TInput>]:
    | BoundFormInput<TInput, Extract<Configuration<TFields[K]> extends { renderer: infer R } ? R : FormRenderer, FormRenderer>, any>
    | BoundFormInputResolver<TInput, any, Extract<Configuration<TFields[K]> extends { renderer: infer R } ? R : FormRenderer, FormRenderer>>
}

type CheckedFields<TInput extends object, TFields extends object> = {
  [K in keyof TFields]: K extends '__proto__' | 'prototype' | 'constructor' ? never
    : [InvalidInput<TInput, K, Configuration<TFields[K]>> | Extract<WrittenKeys<K, TFields[K]>, {
      [Other in Exclude<keyof TFields, K>]: WrittenKeys<Other, TFields[Other]>
    }[Exclude<keyof TFields, K>]>] extends [never] ? unknown : never
}

type FormOptions<TSchema extends RawSchema<object, object>, TFields extends object> =
  Pick<FormDefinition<RawSchemaInput<TSchema>, RawSchemaOutput<TSchema>, unknown, string, Context<TFields>>, 'schema' | 'labels' | 'validators'> & {
    readonly fields: { readonly [K in keyof TFields]: TFields[K] extends (...args: never[]) => unknown ? TFields[K] : Readonly<TFields[K]> }
    readonly sections?: readonly FormSection<Extract<keyof TFields, string>>[]
  }
type FormArgument<TSchema extends RawSchema<object, object>, TFields extends object> =
  Omit<FormOptions<TSchema, TFields>, 'schema' | 'fields'> & {
    schema: TSchema & (string extends keyof RawSchemaInput<TSchema> ? never : unknown)
    fields: TFields & FieldArguments<RawSchemaInput<TSchema>, TFields> & NoInfer<CheckedFields<RawSchemaInput<TSchema>, TFields>>
  }
type Submit<TSchema extends RawSchema<object, object>, TFields extends object> =
  NonNullable<FormDefinition<RawSchemaInput<TSchema>, RawSchemaOutput<TSchema>, unknown, string, Context<TFields>>['submit']>

export function defineForm<TSchema extends RawSchema<object, object>, const TFields extends object, TSubmit extends Submit<TSchema, TFields>>(
  definition: FormArgument<TSchema, TFields> & { submit: TSubmit },
): FormOptions<TSchema, TFields> & { readonly submit: TSubmit }
export function defineForm<TSchema extends RawSchema<object, object>, const TFields extends object>(
  definition: FormArgument<TSchema, TFields> & { submit?: never },
): FormOptions<TSchema, TFields> & { readonly submit?: never }
export function defineForm<TSchema extends RawSchema<object, object>, TFields extends object>(
  definition: Omit<FormOptions<TSchema, TFields>, 'schema' | 'fields'> & { schema: TSchema; fields: TFields; submit?: Submit<TSchema, TFields> },
): unknown {
  const { schema, fields, sections, labels, validators, submit } = definition
  return {
    schema,
    fields: Object.fromEntries(Object.entries(fields as Record<string, FormInput & { binding?: { keys: readonly string[] } }>).map(([key, entry]) => [key, typeof entry === 'function' ? entry : {
      ...entry,
      renderer: typeof entry.renderer === 'string' ? entry.renderer : markRaw(toRaw(entry.renderer)),
      ...(entry.props && { props: { ...entry.props } }),
      ...(entry.behavior && { behavior: { ...entry.behavior } }),
      ...(entry.binding && { binding: { ...entry.binding, keys: [...entry.binding.keys] } }),
    }])),
    ...(sections && { sections: sections.map((section) => ({ ...section, fields: [...section.fields] })) }),
    ...(labels && { labels: { ...labels } }),
    ...(validators && { validators: validators.map(({ path, triggers, ...validator }) => ({
      ...validator, ...(path && { path: [...path] }), ...(triggers && { triggers: [...triggers] }),
    })) }),
    ...(submit && { submit }),
  }
}
