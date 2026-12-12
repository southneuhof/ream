import { computed, watch } from 'vue'
import type { FormDraftSnapshot, FormInputSlotField, FormInput } from './contracts'
import { copyValue, equalValue, fieldKeys, fieldPatch, fieldValue, type RuntimeBinding } from './draft'

export type RuntimeField<TInput extends object, TKey extends string = string> = FormInputSlotField<TKey> &
  Pick<FormInput<TInput>, 'initialValue' | 'behavior'> & { visible: boolean; binding?: RuntimeBinding }

export function createDerivedRuntime<TInput extends object>(options: {
  fields: () => readonly RuntimeField<TInput>[]
  draft: () => Record<string, unknown>
  context: () => Readonly<Record<string, unknown>>
  write: (patch: Record<string, unknown>) => void
}) {
  const context = computed(options.context)
  const plan = computed(() => {
    const fields = options.fields().filter((field) => field.behavior?.derived)
    const original = options.draft(), working = { ...original }
    const writers = new Map(fields.flatMap((field) => fieldKeys(field).map((key) => [key, field] as const)))
    const active = new Set<RuntimeField<TInput>>(), settled = new Set<RuntimeField<TInput>>()
    const preventMutation = () => { throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior.derived cannot write to the draft.') }
    const draft = new Proxy(working, {
      get(target, key) {
        const writer = typeof key === 'string' ? writers.get(key) : undefined
        if (writer) execute(writer)
        return copyValue(Reflect.get(target, key))
      },
      getOwnPropertyDescriptor(target, key) {
        const descriptor = Reflect.getOwnPropertyDescriptor(target, key)
        return descriptor && { ...descriptor, value: copyValue(descriptor.value) }
      },
      set: preventMutation, deleteProperty: preventMutation, defineProperty: preventMutation,
    }) as FormDraftSnapshot<TInput>

    function execute(field: RuntimeField<TInput>) {
      if (settled.has(field)) return
      if (active.has(field)) {
        const cycle = [...active].map(({ key }) => key)
        throw new Error(`[loom][SURFACE_OPTION_INVALID] Form behavior value-effect cycle: ${[...cycle.slice(cycle.indexOf(field.key)), field.key].join(' -> ')}.`)
      }
      active.add(field)
      const next = field.behavior!.derived!({ draft, value: fieldValue(field, working), context: context.value })
      if (!equalValue(fieldValue(field, working), next)) Object.assign(working, fieldPatch(field, next))
      active.delete(field)
      settled.add(field)
    }
    for (let pass = 0; pass < 32; pass += 1) {
      const previous = { ...working }
      settled.clear()
      fields.forEach(execute)
      if (equalValue(previous, working)) return Object.fromEntries(Object.entries(working).filter(([key, value]) => !equalValue(original[key], value)))
    }
    throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior did not converge after 32 passes.')
  })

  function settle() {
    for (let pass = 0; pass < 32; pass += 1) {
      const patch = plan.value
      if (!Object.keys(patch).length) return
      options.write(patch)
    }
    throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior field resolvers did not converge after 32 passes.')
  }

  return { settle, start: () => watch(plan, settle, { immediate: true }) }
}
