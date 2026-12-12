import type { AriaAttributes } from 'vue'
import type { FormOutputs, FormPublisher } from './draft'
import type { FormRenderer, FormRendererModelValue, FormRendererNeedsProps, FormRendererProps } from '../renderers/formContracts'
import type { Label, LabelDictionary } from '../contracts/labels'
import type { MaybePromise } from '../contracts/load'
import type { RawSchema, SchemaParseResult } from '../schemas/contracts'
import type { SchemaIssue, SubmitError } from '../contracts/results'
import type { CallbackScopeContext, ContextRequirements } from '../contracts/contextRequirements'

type DefaultContext = Readonly<Record<string, unknown>>
type InputKeys<T> = Extract<keyof T, string>
export type FormDraft<TInput extends object> = { [K in keyof TInput]?: TInput[K] | null }
type Snapshot<T> = T extends Date | Blob | ((...args: never[]) => unknown) ? T
  : T extends readonly (infer Item)[] ? readonly Snapshot<Item>[]
  : T extends object ? { readonly [K in keyof T]: Snapshot<T[K]> } : T
export type FormDraftSnapshot<TInput extends object> = { readonly [K in keyof FormDraft<TInput>]: Snapshot<FormDraft<TInput>[K]> }
export type FormSubmitContext<TContext extends object = DefaultContext> = Readonly<{ outputs: FormOutputs; context: TContext }>
export interface FormFieldContext<TInput extends object, TContext extends object = {}> extends FormSubmitContext<TContext> {
  readonly draft: FormDraftSnapshot<TInput>
  readonly publish: FormPublisher
}
export interface FormBehaviorContext<TInput extends object, TValue, TContext extends object = DefaultContext> {
  readonly draft: FormDraftSnapshot<TInput>
  readonly value: TValue | null | undefined
  readonly context: TContext
}
export type FormBehavior<TInput extends object = Record<string, unknown>, TValue = unknown, TContext extends object = DefaultContext> =
  { readonly derived?: (context: FormBehaviorContext<TInput, TValue, TContext>) => TValue }
export type FormInput<TInput extends object = Record<string, unknown>, TValue = unknown, R extends FormRenderer = FormRenderer, C extends object = DefaultContext> =
  R extends FormRenderer ? {
    readonly renderer: R
    readonly label?: Label
    readonly span?: number
    readonly visible?: boolean
    readonly required?: boolean
    readonly initialValue?: TValue | null | (() => TValue | null | undefined)
    readonly behavior?: FormBehavior<TInput, TValue, C>
  } & (FormRendererNeedsProps<R, C> extends true ? { readonly props: FormRendererProps<R, C> } : { readonly props?: FormRendererProps<R, C> }) : never
export type FormFieldResolver<TInput extends object, TValue, R extends FormRenderer, C extends object = {}> =
  (scope: FormFieldContext<TInput, C>) => FormInput<TInput, TValue, R, C>
export type FormFieldEntry<TInput extends object, TValue, C extends object = {}, R extends FormRenderer = FormRenderer> =
  FormInput<TInput, TValue, R, C> | FormFieldResolver<TInput, TValue, R, C>
export interface FormFieldBinding<TInput extends object, TValue, K extends InputKeys<TInput> = InputKeys<TInput>> {
  readonly keys: readonly K[]
  readonly read: (values: FormDraftSnapshot<Pick<TInput, K>>) => TValue | null | undefined
  readonly write: (value: NonNullable<TValue>) => Partial<Pick<TInput, K>>
}
export type BoundFormInput<TInput extends object, R extends FormRenderer = FormRenderer, C extends object = {}> = R extends FormRenderer
  ? FormInput<TInput, FormRendererModelValue<R>, R, C> & { readonly binding: FormFieldBinding<TInput, FormRendererModelValue<R>> } : never
export type BoundFormInputResolver<TInput extends object, C extends object = {}, R extends FormRenderer = FormRenderer> =
  (scope: FormFieldContext<TInput, C>) => BoundFormInput<TInput, R, C>
type FieldRenderer<T> = T extends (...args: never[]) => infer Config ? FieldRenderer<Config> : T extends { renderer: infer R extends FormRenderer } ? R : FormRenderer
type RendererFor<TFields, K> = K extends keyof TFields ? FieldRenderer<TFields[K]> : FormRenderer
export type FormFields<TInput extends object, TKeys extends string = InputKeys<TInput>, C extends object = {}, TFields extends object = {}> =
  keyof TInput extends never ? object : { readonly [K in TKeys]?: K extends keyof TInput
    ? FormFieldEntry<TInput, TInput[K], C, RendererFor<TFields, K>>
    : BoundFormInput<TInput, RendererFor<TFields, K>, C> | BoundFormInputResolver<TInput, C, RendererFor<TFields, K>> }
export type FormFieldsContext<TFields extends object> = ContextRequirements<CallbackScopeContext<TFields[keyof TFields]>>
export type FormSection<K extends string = string> = Readonly<{ title: string; description?: string; fields: readonly K[] }>
export interface FormDefinition<I extends object = Record<string, unknown>, O extends object = Record<string, unknown>, R = unknown,
  K extends string = InputKeys<I>, C extends object = DefaultContext, F extends object = {}> {
  readonly schema: RawSchema<I, O>
  readonly fields: F & FormFields<I, K, C, F>
  readonly sections?: readonly FormSection[]
  readonly labels?: LabelDictionary
  readonly validators?: readonly FormValidatorDescriptor<I, O, C>[]
  readonly submit?: (output: O, scope: FormSubmitContext<C>) => MaybePromise<R>
}
export type FormValidationTrigger = 'blur' | 'submit'
export type FormDefinitionValidatorResult = void | SchemaIssue | readonly SchemaIssue[]
export interface FormDefinitionValidatorContext<I extends object, O extends object, C extends object = DefaultContext> {
  data: O
  draft: FormDraftSnapshot<I>
  initial: FormDraftSnapshot<I>
  context: C
  field?: string
  signal: AbortSignal
}
export interface FormValidatorDescriptor<I extends object, O extends object, C extends object = DefaultContext> {
  readonly validate: (scope: FormDefinitionValidatorContext<I, O, C>) => MaybePromise<FormDefinitionValidatorResult>
  readonly triggers?: readonly FormValidationTrigger[]
  readonly path?: readonly (string | number)[]
}
export type BaseInputControlBindings = Readonly<Pick<AriaAttributes, 'aria-describedby' | 'aria-invalid' | 'aria-required'> & { id: string; disabled: boolean; required: boolean }>
export type FormInputSlotField<K extends string> = Pick<FormInput, 'renderer' | 'span'> & Readonly<{
  key: K
  label: string
  required: boolean
  props: Readonly<Record<string, unknown>>
}>
export interface FormInputSlotProps<I extends object, K extends string> {
  readonly value: K extends keyof I ? FormDraftSnapshot<I>[K] : unknown
  readonly draft: FormDraftSnapshot<I>
  readonly field: FormInputSlotField<K>
  readonly setValue: (value: K extends keyof I ? FormDraft<I>[K] : unknown) => void
  readonly setError: (message: string | undefined) => void
  readonly error?: string
  readonly controlBindings: BaseInputControlBindings
  readonly touched: boolean
  readonly disabled: boolean
  readonly validating: boolean
  readonly formValidating: boolean
}
export interface FormSubmitOptions<I extends object, O extends object = I, R = unknown, C extends object = DefaultContext> {
  readonly values?: Partial<I>
  readonly run?: (output: O, scope: FormSubmitContext<C>) => MaybePromise<R>
  readonly confirm?: { readonly title: string; readonly message: string }
}
export interface FormActionSlotProps<I extends object = Record<string, unknown>, O extends object = I, R = unknown, C extends object = DefaultContext> {
  readonly submit: (options?: FormSubmitOptions<I, O, R, C>) => Promise<void>
  readonly reset: () => void
  readonly refresh: () => Promise<void>
  readonly submitting: boolean
  readonly submitPending: boolean
  readonly postWriteError: SubmitError | undefined
  readonly validating: boolean
  readonly dirty: boolean
  readonly inputPending: boolean
}
export type FormSubmission<O extends object, R> = Readonly<{ result: R; values: Readonly<O>; refreshError?: SubmitError }>
export interface FormExposed<I extends object, O extends object, R = unknown, C extends object = DefaultContext> extends FormActionSlotProps<I, O, R, C> {
  readonly draft: FormDraftSnapshot<I>
  readonly validate: () => Promise<SchemaParseResult<O>>
}
export type FormSlots<I extends object, K extends string = InputKeys<I>, O extends object = I, R = unknown, C extends object = DefaultContext> =
  { [Key in K as `input:${Key}`]?: (props: FormInputSlotProps<I, Key>) => unknown } & {
    loading?: () => unknown
    'load-error'?: (props: { readonly error: SubmitError; readonly refresh: () => Promise<void> }) => unknown
    actions?: (props: FormActionSlotProps<I, O, R, C>) => unknown
  }
