export const commonProps = {
  field: { type: String, default: '' },
  label: { type: String, default: '' },
  helperMessage: { type: String, default: '' },
  disabled: Boolean,
  error: { type: String, default: '' },
  required: Boolean,
}

export interface TouchValidationEvents { 'validation:touch': [] }
export interface ValidationEvents extends TouchValidationEvents { 'validation:error': [message: string | undefined] }
