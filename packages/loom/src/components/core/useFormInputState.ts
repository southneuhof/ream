import { computed, inject, provide, ref, type InjectionKey } from 'vue'

function createPendingRegistry(track: boolean) {
  const pending = ref(0)
  return {
    pending: computed(() => pending.value > 0),
    begin() {
      if (track) pending.value += 1
      let released = false
      return {
        release: () => {
          if (released) return
          released = true
          if (track) pending.value -= 1
        },
      }
    },
  }
}

const key: InjectionKey<ReturnType<typeof createPendingRegistry>> = Symbol.for('loom-form-input-pending')
const standalone = createPendingRegistry(false)

export function provideFormInputPending() {
  const registry = createPendingRegistry(true)
  provide(key, registry)
  return registry
}

export function useFormInputPending() {
  return inject(key, standalone)
}
