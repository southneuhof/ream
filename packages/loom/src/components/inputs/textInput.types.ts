import type { InputHTMLAttributes } from 'vue'

export type TextInputConstraint = 'number' | 'integer' | 'integerString' | 'decimal' | 'text'
export type NumericTextInputConstraint = 'number' | 'integer' | 'decimal'

export type TextInputDataAttributes = {
  [TAttribute in `data-${string}`]?: string | number | boolean | null | undefined
}

export type TextInputProps = {
  name?: string
  autocomplete?: string
  maxlength?: InputHTMLAttributes['maxlength']
  readonly?: boolean
  placeholder?: string
  prefix?: string
  suffix?: string
  icon?: string
  type?: string
  constraint?: readonly TextInputConstraint[]
  field?: string
  label?: string
  helperMessage?: string
  disabled?: boolean
  error?: string
  required?: boolean
}

export type PasswordInputProps = Omit<TextInputProps, 'type' | 'constraint'> & {
  constraint?: readonly ('number' | 'text')[]
  inputClass?: string
}

export type TextInputModelValue<TConstraint extends readonly TextInputConstraint[]> = TConstraint extends readonly [infer TConstraintValue]
  ? TConstraintValue extends NumericTextInputConstraint ? number | undefined : string | undefined
  : number extends TConstraint['length'] ? string | number | undefined : string | undefined

export type TextareaInputConstraint = 'number' | 'text'

type TextareaConstraintModelValue<TConstraint extends readonly TextareaInputConstraint[]> = 1 extends TConstraint['length']
  ? 'number' extends TConstraint[0]
    ? Exclude<TConstraint['length'], 1> extends never
      ? 'text' extends TConstraint[0] ? string | number | undefined : number | undefined
      : string | number | undefined
    : string | undefined
  : string | undefined

export type TextareaInputModelValue<
  TConstraint extends readonly TextareaInputConstraint[] | undefined = readonly ['text', 'number'],
> = TConstraint extends readonly TextareaInputConstraint[]
  ? TextareaConstraintModelValue<TConstraint>
  : TConstraint extends undefined
    ? string | undefined
    : never
