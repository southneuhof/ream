import type { AriaAttributes, Component, FunctionalComponent, InputHTMLAttributes } from 'vue'
import type { builtInFormRenderers } from './form'
import type { TableInputProps } from '../components/composites/form-inputs/tableInput.types'
import type { LookupInputBaseProps, LookupInputSource, LookupTable } from '../components/composites/form-inputs/lookupInput.types'
import type { TextInputDataAttributes } from '../components/inputs/textInput.types'
import type { DrawingCanvasProps, FileInputMode, FileInputModelValue, FileInputProps, ImageInputProps } from '../components/inputs/fileInput.types'

type PublicFormProps<T> = T extends abstract new (...args: infer _TArgs) => infer TInstance
  ? TInstance extends { $props: infer TProps } ? TProps : never
  : T extends FunctionalComponent<infer TProps> ? TProps : never

type BuiltInFormRendererComponents = typeof builtInFormRenderers
export interface FormRendererComponents extends BuiltInFormRendererComponents {}
export type FormRendererKey = keyof FormRendererComponents & string
export type FormRenderer = FormRendererKey | Component

type FormOwnedProp =
  | 'required' | 'label' | 'modelValue' | 'model-value' | 'onUpdate:modelValue' | 'onUpdate:model-value'
  | 'value' | 'setValue' | 'draft' | 'field' | 'error' | 'touched' | 'validating' | 'formValidating'
  | 'onValidation:touch' | 'onValidation:error' | 'validation:touch' | 'validation:error'

type LookupFormProps<TContext extends object> = Omit<LookupInputBaseProps<object, TContext>, 'table'> & LookupInputSource<object> & {
  table: Omit<LookupTable<never, TContext>, 'schema'> & Pick<LookupTable<object, TContext>, 'schema'>
}

interface FormPropOverrides<TContext extends object> {
  table: TableInputProps<object, object, TContext>
  lookup: LookupFormProps<TContext>
  file: FileInputProps<FileInputMode, boolean>
  image: ImageInputProps<FileInputMode, boolean>
  canvas: DrawingCanvasProps<FileInputMode>
}

export type FormRendererPropBag<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> =
  TRenderer extends keyof FormPropOverrides<TContext> ? FormPropOverrides<TContext>[TRenderer]
  : PublicFormProps<TRenderer extends FormRendererKey ? FormRendererComponents[TRenderer] : TRenderer>

type WithoutFormOwnedProps<TProps> = TProps extends object ? Omit<TProps, FormOwnedProp> : never

export type FormRendererProps<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> =
  WithoutFormOwnedProps<FormRendererPropBag<TRenderer, TContext>> &
  (TRenderer extends 'text' | 'password' ? TextInputDataAttributes & AriaAttributes & Pick<InputHTMLAttributes, 'id' | 'role' | 'inputmode' | 'minlength' | 'pattern' | 'title' | 'tabindex'> : {})

type RequiredKeys<TObject> = TObject extends object
  ? { [TKey in keyof TObject]-?: {} extends Pick<TObject, TKey> ? never : TKey }[keyof TObject]
  : never

export type FormRendererNeedsProps<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> =
  [RequiredKeys<FormRendererProps<TRenderer, TContext>>] extends [never] ? false : true

export type FormComponentModelInput<TComponent> = PublicFormProps<TComponent> extends infer TProps
  ? (TProps extends { modelValue?: unknown } ? TProps['modelValue'] : never) : never

type ModelUpdateValue<TComponent> = PublicFormProps<TComponent> extends infer TProps
  ? TProps extends { 'onUpdate:modelValue'?: (...args: infer TArgs) => unknown }
    ? TArgs extends [infer TValue, ...unknown[]] ? TValue : never : never : never

export type FormRendererModelValue<TRenderer extends FormRenderer> = TRenderer extends 'table'
  ? Exclude<TableInputProps<object, object>['modelValue'], undefined>
  : TRenderer extends 'file' | 'image' ? FileInputModelValue<FileInputMode, boolean>
  : TRenderer extends 'canvas' ? FileInputModelValue<FileInputMode, false>
  : TRenderer extends FormRendererKey ? Exclude<FormComponentModelInput<FormRendererComponents[TRenderer]>, undefined>
  : ModelUpdateValue<TRenderer>
