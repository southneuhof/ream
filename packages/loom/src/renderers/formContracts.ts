import type { AriaAttributes, InputHTMLAttributes } from 'vue'
import type { Component, FunctionalComponent } from 'vue'
import type { builtInFormRenderers } from './form'
import type { TableInputProps } from '../components/composites/form-inputs/tableInput.types'
import type { LookupInputBaseProps, LookupInputSource, LookupTable } from '../components/composites/form-inputs/lookupInput.types'
import type { TextInputConstraint, TextInputDataAttributes, TextInputModelValue, TextareaInputConstraint, TextareaInputModelValue } from '../components/inputs/textInput.types'
import type { CheckboxGroupInputModelValue, OptionFromProps, RadioInputModelValue, SelectInputModelValue } from '../components/inputs/selectInput.types'
import type { DrawingCanvasProps, FileInputMode, FileInputModelValue, FileInputProps, ImageInputProps } from '../components/inputs/fileInput.types'

type PublicFormProps<T> = T extends abstract new (...args: infer _TArgs) => infer TInstance
  ? TInstance extends { $props: infer TProps }
    ? TProps
    : never
  : T extends FunctionalComponent<infer TProps>
    ? TProps
    : never

type BuiltInFormRendererComponents = typeof builtInFormRenderers

export interface FormRendererComponents extends BuiltInFormRendererComponents {}

export type FormRendererKey = keyof FormRendererComponents & string

export type FormRenderer = FormRendererKey | Component

type FormOwnedProp =
  | 'required'
  | 'label'
  | 'modelValue'
  | 'model-value'
  | 'onUpdate:modelValue'
  | 'onUpdate:model-value'
  | 'value'
  | 'setValue'
  | 'draft'
  | 'field'
  | 'error'
  | 'touched'
  | 'validating'
  | 'formValidating'
  | 'onValidation:touch'
  | 'onValidation:error'
  | 'validation:touch'
  | 'validation:error'

type LookupFormProps<TContext extends object> = Omit<LookupInputBaseProps<object, TContext>, 'table'> & LookupInputSource<object> & {
  table: Omit<LookupTable<never, TContext>, 'schema'> & Pick<LookupTable<object, TContext>, 'schema'>
}

export type FormRendererPropBag<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> = TRenderer extends 'table'
  ? TableInputProps<object, object, TContext>
  : TRenderer extends 'lookup'
    ? LookupFormProps<TContext>
    : TRenderer extends 'file'
      ? FileInputProps<FileInputMode, boolean>
      : TRenderer extends 'image'
        ? ImageInputProps<FileInputMode, boolean>
        : TRenderer extends 'canvas'
          ? DrawingCanvasProps<FileInputMode>
          : TRenderer extends FormRendererKey
            ? PublicFormProps<FormRendererComponents[TRenderer]>
            : PublicFormProps<TRenderer>

type WithoutFormOwnedProps<TProps> = TProps extends object ? Omit<TProps, FormOwnedProp> : never

export type FormRendererProps<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> =
  WithoutFormOwnedProps<FormRendererPropBag<TRenderer, TContext>> &
  (TRenderer extends 'text' | 'password' ? TextInputDataAttributes & AriaAttributes & Pick<InputHTMLAttributes, 'id' | 'role' | 'inputmode' | 'minlength' | 'pattern' | 'title' | 'tabindex'> : {})

type RequiredKeys<TObject> = TObject extends object
  ? {
      [TKey in keyof TObject]-?: {} extends Pick<TObject, TKey> ? never : TKey
    }[keyof TObject]
  : never

export type FormRendererNeedsProps<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> = [RequiredKeys<FormRendererProps<TRenderer, TContext>>] extends [never]
  ? false
  : true

export type FormComponentModelInput<TComponent> = PublicFormProps<TComponent> extends infer TProps ? (TProps extends { modelValue?: unknown } ? TProps['modelValue'] : never) : never

type ModelUpdateValue<TComponent> =
  PublicFormProps<TComponent> extends infer TProps
    ? TProps extends { 'onUpdate:modelValue'?: (...args: infer TArgs) => unknown }
      ? TArgs extends [infer TValue, ...unknown[]]
        ? TValue
        : never
      : never
    : never

type MatchingModelValue<TComponent> = [Exclude<FormComponentModelInput<TComponent>, undefined>] extends [Exclude<ModelUpdateValue<TComponent>, undefined>]
  ? [Exclude<ModelUpdateValue<TComponent>, undefined>] extends [Exclude<FormComponentModelInput<TComponent>, undefined>]
    ? Exclude<FormComponentModelInput<TComponent>, undefined>
    : never
  : never

export type FormRendererModelValue<TRenderer extends FormRenderer> = TRenderer extends 'table'
  ? Exclude<TableInputProps<object, object>['modelValue'], undefined>
  : TRenderer extends 'file' | 'image'
    ? FileInputModelValue<FileInputMode, boolean>
    : TRenderer extends 'canvas'
      ? FileInputModelValue<FileInputMode, false>
      : TRenderer extends FormRendererKey
        ? MatchingModelValue<FormRendererComponents[TRenderer]>
        : ModelUpdateValue<TRenderer>

type Mode<TProps> = 'mode' extends keyof TProps ? TProps extends { mode?: infer TMode extends FileInputMode }
  ? TMode | (undefined extends TProps['mode'] ? 'asset' : never) : 'asset' : 'asset'
type Multi<TProps> = 'multi' extends keyof TProps ? TProps extends { multi?: infer TMulti extends boolean } ? TMulti | Extract<TProps['multi'], undefined> : false : false
type LookupOptions<TProps> = TProps extends { source: { load: infer TLoad } } ? TProps & { load: TLoad } : TProps

type WidenedStringOptions<TModel, TValue, TProps> = [TValue] extends [never] ? never
  : [TModel | TValue] extends [string] ? string extends TModel ? unknown : never
  : TProps extends { multi: true }
    ? [TModel | TValue] extends [readonly string[]] ? string[] extends TModel ? unknown : never : never
    : never

export type ConfiguredFormModel<TRenderer extends FormRenderer, TProps> =
  TRenderer extends 'text' ? TextInputModelValue<TProps extends { constraint: infer C extends readonly TextInputConstraint[] } ? C : readonly ['decimal', 'text']>
  : TRenderer extends 'textarea' ? TextareaInputModelValue<'constraint' extends keyof TProps ? Extract<TProps['constraint'], readonly TextareaInputConstraint[] | undefined> : undefined>
  : TRenderer extends 'lookup' ? SelectInputModelValue<LookupOptions<TProps>>
  : TRenderer extends 'select' ? SelectInputModelValue<TProps>
  : TRenderer extends 'radio' ? RadioInputModelValue<TProps>
  : TRenderer extends 'checkbox-group' ? CheckboxGroupInputModelValue<TProps>
  : TRenderer extends 'file' | 'image' ? FileInputModelValue<Mode<TProps>, Multi<TProps>>
  : TRenderer extends 'canvas' ? FileInputModelValue<Mode<TProps>, false>
  : TRenderer extends 'table' ? TProps extends { mode: 'inline'; createRow: () => infer TRow extends object } ? TRow[] : FormRendererModelValue<TRenderer>
  : FormRendererModelValue<TRenderer>

export type FormModelOptions<TRenderer extends FormRenderer, TProps, TValue> =
  [NonNullable<ConfiguredFormModel<TRenderer, TProps>>] extends [NonNullable<TValue>]
    ? TRenderer extends FormRendererKey ? unknown
      : [ConfiguredFormModel<TRenderer, TProps>] extends [never] ? never
      : [NonNullable<TValue>] extends [NonNullable<FormComponentModelInput<TRenderer>>] ? unknown : never
    : TRenderer extends 'select' | 'radio' | 'lookup'
      ? WidenedStringOptions<NonNullable<ConfiguredFormModel<TRenderer, TProps>>, NonNullable<TValue>, TProps>
      : never

export type FormPropOptions<TRenderer extends FormRenderer, TProps, TContext extends object> =
  TProps extends FormRendererProps<TRenderer, TContext>
    ? Exclude<keyof TProps, keyof FormRendererProps<TRenderer, TContext> | { [K in keyof TProps]-?: TProps[K] extends undefined ? K : never }[keyof TProps]> extends never
      ? TRenderer extends 'file' | 'image' | 'canvas'
        ? Mode<TProps> extends 'asset' ? unknown : { destination?: never; upload?: never } extends Pick<TProps, Extract<keyof TProps, 'destination' | 'upload'>> ? unknown : never
        : TRenderer extends 'lookup'
          ? TProps extends { table: Pick<LookupTable<Extract<OptionFromProps<LookupOptions<TProps>>, object>, TContext>, 'columns'> } ? unknown : never
          : unknown
      : never
    : never
