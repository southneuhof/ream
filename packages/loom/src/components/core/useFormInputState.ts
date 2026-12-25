import { computed, inject, provide, shallowReactive, type InjectionKey } from 'vue'

const key: InjectionKey<Set<symbol>> = Symbol.for('loom-form-input-pending')

export function provideFormInputPending() {
  const operations = shallowReactive(new Set<symbol>())
  provide(key, operations)
  return computed(() => operations.size > 0)
}

export function useFormInputPending() {
  const operations = inject(key, null)
  return () => {
    const id = Symbol()
    operations?.add(id)
    return () => { operations?.delete(id) }
  }
}
