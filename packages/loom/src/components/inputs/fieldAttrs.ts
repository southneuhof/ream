import type { BaseInputControlBindings } from '../../forms/contracts'

interface FieldProps { label?: string; helperMessage?: string; error?: string; disabled?: boolean; required?: boolean }

const fieldKeys = new Set(['class', 'style', 'id', 'aria-describedby', 'aria-invalid', 'aria-required', 'ariaDescribedby', 'ariaInvalid', 'ariaRequired'])

export function fieldControlAttrs({ disabled, required }: FieldProps, attrs: Record<string, unknown>) {
  return { disabled, required, ...Object.fromEntries(Object.entries(attrs).filter(([key]) => fieldKeys.has(key))) }
}

export function fieldAttrs({ label, helperMessage, error, disabled, required }: FieldProps, attrs: Record<string, unknown>) {
  return { label, helperMessage, error, ...fieldControlAttrs({ disabled, required }, attrs) }
}

export function fieldLabel(label?: string, required?: boolean) {
  return label ? (required ? `${label}*` : label) : undefined
}

export function nativeAttrs(attrs: Record<string, unknown>, bindings?: BaseInputControlBindings) {
  const { maxlength, maxLength = maxlength, ...native } = Object.fromEntries(Object.entries(attrs).filter(([key]) => !fieldKeys.has(key)))
  return { ...native, ...(maxLength == null ? undefined : { maxLength: Number(maxLength) }), ...bindings }
}
