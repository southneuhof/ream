import type { ClassValue, StyleValue } from 'vue'
import type { MaybePromise, RecordIdentity, RecordLoadContext, SubmitError } from '../contracts'
import type { QueryNamespace } from '../query/client'
import type { FormActionSlotProps, FormDefinition, FormDraft, FormDraftSnapshot, FormSlots, FormSubmitContext, FormSubmitOptions } from './contracts'

type DefaultContext = Readonly<Record<string, unknown>>
export type BeforeSubmit<TInput extends object, TOutput extends object, TRecord extends object = object> =
  (context: { output: Readonly<TOutput>; original: Readonly<TRecord> | undefined; draft: FormDraftSnapshot<TInput> }) => MaybePromise<boolean>
export type FormSubmit<TOutput extends object, TResult, TContext extends object = DefaultContext> =
  (output: TOutput, scope: FormSubmitContext<TContext>) => MaybePromise<TResult>
export interface FormRuntimeProps<TInput extends object, TContext extends object = DefaultContext> {
  modelValue?: FormDraft<TInput> | undefined; 'onUpdate:modelValue'?: (value: FormDraftSnapshot<TInput>) => void
  initialData?: FormDraft<TInput>; load?: (context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>
  id?: RecordIdentity; resource?: string; namespace?: QueryNamespace; searchParameters?: Record<string, unknown>
  context?: TContext; normalizeError?: (error: unknown) => SubmitError; disabled?: boolean; submitLabel?: string; submittingLabel?: string
}
export type FormBindingProps<TInput extends object, TOutput extends object, TResult, TContext extends object = DefaultContext> =
  | { submit: FormSubmit<TOutput, TResult, TContext>; modelValue?: FormDraft<TInput> | undefined }
  | { submit?: never; modelValue: FormDraft<TInput> | undefined }
export type FormProps<TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown,
  TKeys extends string = Extract<keyof TInput, string>, TContext extends object = DefaultContext, TFields extends object = {}> =
  Omit<FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>, 'submit'> & FormRuntimeProps<TInput, TContext> &
  { beforeSubmit?: BeforeSubmit<TInput, TOutput>; original?: object } & FormBindingProps<TInput, TOutput, TResult, TContext>
export type DialogFormCloseReason = 'cancel' | 'dismiss'
export interface DialogFormCloseContext { reason: DialogFormCloseReason; dirty: boolean; submitting: boolean; validating: boolean }
export interface DialogFormPresentationProps {
  open?: boolean; title?: string; description?: string; closeOnSubmitted?: boolean
  beforeClose?: (context: DialogFormCloseContext) => MaybePromise<boolean>; cancelLabel?: string; class?: ClassValue; style?: StyleValue
}
export type DialogFormProps<TInput extends object = Record<string, unknown>, TOutput extends object = Record<string, unknown>, TResult = unknown,
  TKeys extends string = Extract<keyof TInput, string>, TContext extends object = DefaultContext, TFields extends object = {}> =
  FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> & DialogFormPresentationProps
type RequestClose = (reason: DialogFormCloseReason) => Promise<boolean>
export type DialogFormSlots<TInput extends object, TKeys extends string = Extract<keyof TInput, string>, TOutput extends object = TInput,
  TResult = unknown, TContext extends object = DefaultContext> = Omit<FormSlots<TInput, TKeys, TOutput, TResult, TContext>, 'form-actions'> &
  { [K in 'title' | 'description' | 'before-form' | 'after-form']?: (props: { readonly requestClose: RequestClose }) => unknown } & {
    trigger?: (props: { readonly setOpen: (value: boolean) => void; readonly disabled: boolean }) => unknown
    'form-actions'?: (props: Omit<FormActionSlotProps<TInput, TOutput, TResult, TContext>, 'submit'> & {
      submit: (options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>) => Promise<void> | undefined; requestClose: RequestClose
    }) => unknown
  }
