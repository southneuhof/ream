import type { FormRenderer } from '../renderers/formContracts'
import type { RawSchema, RawSchemaInput, RawSchemaOutput } from '../schemas'
import type { BoundFormInput, BoundFormInputResolver, FormDefinition, FormFieldEntry, FormFieldsContext, FormSection } from './contracts'
import type { FormRuntimeProps } from './props'

type Context<T extends object> = [FormFieldsContext<T>] extends [never] ? {} : Extract<FormFieldsContext<T>, object>
type FieldArgs<I extends object, F extends object> = { [K in keyof I]?: FormFieldEntry<I, I[K], any> } &
  { [K in Exclude<keyof F, keyof I>]: BoundFormInput<I, FormRenderer, any> | BoundFormInputResolver<I, any, FormRenderer> }
type SchemaDef<S extends RawSchema<object, object>, F extends object> = FormDefinition<RawSchemaInput<S>, RawSchemaOutput<S>, unknown, string, Context<F>>
type FormOptions<S extends RawSchema<object, object>, F extends object> = Pick<SchemaDef<S, F>, 'schema' | 'labels' | 'validators'> &
  Pick<FormRuntimeProps<RawSchemaInput<S>>, 'submitLabel' | 'submittingLabel'> & {
  readonly fields: Readonly<F>; readonly sections?: readonly FormSection<Extract<keyof F, string>>[]
}
type FormArg<S extends RawSchema<object, object>, F extends object> = Omit<FormOptions<S, F>, 'schema' | 'fields'> & { schema: S; fields: F & FieldArgs<RawSchemaInput<S>, F> }
type Submit<S extends RawSchema<object, object>, F extends object> = NonNullable<SchemaDef<S, F>['submit']>

export function defineForm<S extends RawSchema<object, object>, const F extends object, TSubmit extends Submit<S, F>>(
  definition: FormArg<S, F> & { submit: TSubmit },
): FormOptions<S, F> & { readonly submit: TSubmit }
export function defineForm<S extends RawSchema<object, object>, const F extends object>(
  definition: FormArg<S, F> & { submit?: never },
): FormOptions<S, F> & { readonly submit?: never }
export function defineForm<S extends RawSchema<object, object>, F extends object>(
  definition: Omit<FormOptions<S, F>, 'schema' | 'fields'> & { schema: S; fields: F; submit?: Submit<S, F> },
): unknown { return definition }
