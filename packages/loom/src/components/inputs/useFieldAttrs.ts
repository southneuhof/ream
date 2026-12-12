import { useAttrs } from 'vue'

type FieldProps = { label?: string; helperMessage?: string; error?: string; disabled?: boolean; required?: boolean }

const fieldKeys = new Set(['class', 'style', 'id', 'aria-describedby', 'aria-invalid', 'aria-required', 'ariaDescribedby', 'ariaInvalid', 'ariaRequired'])

export function useFieldAttrs(props: FieldProps) {
  const attrs = useAttrs()
  return {
    fieldProps: () => ({
      label: props.label, helperMessage: props.helperMessage, error: props.error,
      disabled: props.disabled, required: props.required,
      ...Object.fromEntries(Object.entries(attrs).filter(([key]) => fieldKeys.has(key))),
    }),
    nativeAttrs: () => {
      const { maxlength, maxLength = maxlength, ...native } = Object.fromEntries(
        Object.entries(attrs).filter(([key]) => !fieldKeys.has(key)),
      )
      return maxLength == null ? native : { ...native, maxLength: Number(maxLength) }
    },
  }
}
