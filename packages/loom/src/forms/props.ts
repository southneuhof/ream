import type { ClassValue, StyleValue } from 'vue'
import type { FormSubmitOptions, FormSubmitContext, FormActionSlotProps, FormDefinition, FormDraft, FormDraftSnapshot, FormSlots } from './contracts'
import type { MaybePromise, RecordIdentity, RecordLoadContext } from '../contracts/load'
import type { QueryNamespace } from '../query/contracts'
import type { SubmitError } from '../contracts/results'

export type BeforeSubmit<TInput extends object, TOutput extends object, TRecord extends object = object> =
  (context: { output: Readonly<TOutput>; original: Readonly<TRecord> | undefined; draft: FormDraftSnapshot<TInput> }) => MaybePromise<boolean>

export type FormSubmit<TOutput extends object, TResult, TContext extends object = Readonly<Record<string, unknown>>> =
  (output: TOutput, scope: FormSubmitContext<TContext>) => MaybePromise<TResult>

export interface FormRuntimeProps<TInput extends object, TContext extends object = Readonly<Record<string, unknown>>> {
  modelValue?: FormDraft<TInput> | undefined
  'onUpdate:modelValue'?: (value: FormDraftSnapshot<TInput>) => void
  initialData?: FormDraft<TInput>
  load?: (context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>
  id?: RecordIdentity
  resource?: string
  namespace?: QueryNamespace
  searchParameters?: Record<string, unknown>
  context?: TContext
  normalizeError?: (error: unknown) => SubmitError
  disabled?: boolean
  submitLabel?: string
  submittingLabel?: string
}
export type FormBindingProps<TInput extends object, TOutput extends object, TResult, TContext extends object = Readonly<Record<string, unknown>>> =
  | { submit: FormSubmit<TOutput, TResult, TContext>; modelValue?: FormDraft<TInput> | undefined }
  | { submit?: never; modelValue: FormDraft<TInput> | undefined }

export type FormProps<TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown,
  TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {},
> = Omit<FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>, 'submit'> &
  FormRuntimeProps<TInput, TContext> & { beforeSubmit?: BeforeSubmit<TInput, TOutput>; original?: object } & FormBindingProps<TInput, TOutput, TResult, TContext>

export type DialogFormCloseReason = 'cancel' | 'dismiss'
export interface DialogFormCloseContext {
  reason: DialogFormCloseReason
  dirty: boolean
  submitting: boolean
  validating: boolean
}
export interface DialogFormPresentationProps {
  open?: boolean
  title?: string
  description?: string
  closeOnSubmitted?: boolean
  beforeClose?: (context: DialogFormCloseContext) => MaybePromise<boolean>
  cancelLabel?: string
  class?: ClassValue
  style?: StyleValue
}
export type DialogFormProps<TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown,
  TKeys extends string = Extract<keyof TInput, string>, TContext extends object = Readonly<Record<string, unknown>>, TFields extends object = {},
> = FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> & DialogFormPresentationProps

type DialogSlots = 'title' | 'description' | 'header' | 'footer'
type RequestClose = (reason: DialogFormCloseReason) => Promise<boolean>
export type DialogFormSlots<TInput extends object, TKeys extends string = Extract<keyof TInput, string>, TOutput extends object = TInput,
  TResult = unknown, TContext extends object = Readonly<Record<string, unknown>>,
> = Omit<FormSlots<TInput, TKeys, TOutput, TResult, TContext>, 'actions'> &
  { [K in DialogSlots]?: (props: { readonly requestClose: RequestClose }) => unknown } & {
    trigger?: (props: { readonly setOpen: (value: boolean) => void; readonly disabled: boolean }) => unknown
    actions?: (props: Omit<FormActionSlotProps<TInput, TOutput, TResult, TContext>, 'submit'> & {
      submit: (options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>) => Promise<void> | undefined
      requestClose: RequestClose
    }) => unknown
  }
