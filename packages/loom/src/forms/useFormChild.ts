import { computed, shallowRef, useSlots } from 'vue'
import type { FormExposed, FormSubmitOptions } from './contracts'

export function useFormChild<TInput extends object, TOutput extends object, TResult, TContext extends object>() {
  const instance = shallowRef<FormExposed<TInput, TOutput, TResult, TContext> | null>(null)
  const slots = useSlots()
  return {
    instance,
    slotNames: () => Object.keys(slots).filter(n => n === 'loading' || n === 'error' || n.startsWith('input:')),
    state: {
      draft: computed(() => instance.value?.draft), dirty: computed(() => instance.value?.dirty ?? false),
      submitting: computed(() => instance.value?.submitting ?? false), submitPending: computed(() => instance.value?.submitPending ?? false),
      postWriteError: computed(() => instance.value?.postWriteError), validating: computed(() => instance.value?.validating ?? false),
      inputPending: computed(() => instance.value?.inputPending ?? false),
    },
    actions: {
      validate: () => instance.value?.validate(),
      submit: (options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>) => instance.value?.submit(options),
      reset: () => instance.value?.reset(), refresh: () => instance.value?.refresh(),
    },
  }
}
