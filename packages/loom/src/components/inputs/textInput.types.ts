import type { InputHTMLAttributes } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import type { RemixIconName } from '../base/Icon.vue'

export type TextInputDataAttributes = { [TAttribute in `data-${string}`]?: string | number | boolean | null | undefined }
export type TextInputProps = {
  variant?: FieldVariant
  name?: string; autocomplete?: string; maxlength?: InputHTMLAttributes['maxlength']; readonly?: boolean
  placeholder?: string; prefix?: string; suffix?: string; icon?: RemixIconName; type?: string
  field?: string; label?: string; helperMessage?: string; disabled?: boolean; error?: string; required?: boolean
}
export type PasswordInputProps = Omit<TextInputProps, 'type'>
