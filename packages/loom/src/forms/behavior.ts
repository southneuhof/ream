import { computed, watch, type ComputedRef } from 'vue'
import type { FormDraftSnapshot, FormInput, FormInputSlotField } from './contracts'
import { copyValue, equalValue, fieldPatch, fieldValue, type RuntimeBinding } from './draft'

export type RuntimeField<TInput extends object, TKey extends string = string> = FormInputSlotField<TKey> &
  Pick<FormInput<TInput>, 'initialValue' | 'behavior'> & { visible: boolean; binding?: RuntimeBinding }

export function createDerivedRuntime<TInput extends object>(options: {
  resolved: ComputedRef<{ fields: readonly RuntimeField<TInput>[]; owners: ReadonlyMap<string, RuntimeField<TInput>> }>
  draft: () => Record<string, unknown>; context: () => Readonly<Record<string, unknown>>; write: (patch: Record<string, unknown>) => void
}) {
  const plan = computed(() => {
    const { fields, owners } = options.resolved.value
    const derived = fields.filter(f => f.behavior?.derived)
    if (!derived.length) return {}
    const original = options.draft()
    const working = { ...original }
    const ctx = options.context()
    const active = new Set<RuntimeField<TInput>>()
    const settled = new Set<RuntimeField<TInput>>()
    const draft = new Proxy(working, {
      get(target, key) {
        const writer = typeof key === 'string' ? owners.get(key) : undefined
        if (writer?.behavior?.derived) execute(writer)
        return copyValue(Reflect.get(target, key))
      },
      set: () => { throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior.derived cannot write to the draft.') },
    }) as FormDraftSnapshot<TInput>
    function execute(field: RuntimeField<TInput>) {
      if (settled.has(field)) return
      if (active.has(field)) {
        const cycle = [...active].map(f => f.key)
        throw new Error(`[loom][SURFACE_OPTION_INVALID] Form behavior value-effect cycle: ${[...cycle.slice(cycle.indexOf(field.key)), field.key].join(' -> ')}.`)
      }
      active.add(field)
      const next = field.behavior!.derived!({ draft, value: fieldValue(field, working), context: ctx })
      if (!equalValue(fieldValue(field, working), next)) Object.assign(working, fieldPatch(field, next))
      active.delete(field); settled.add(field)
    }
    for (let pass = 0; pass < 16; pass += 1) {
      const previous = { ...working }; settled.clear(); derived.forEach(execute)
      if (equalValue(previous, working)) return Object.fromEntries(Object.entries(working).filter(([k, v]) => !equalValue(original[k], v)))
    }
    throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior did not converge.')
  })
  function settle() {
    for (let pass = 0; pass < 16; pass += 1) {
      const patch = plan.value
      if (!Object.keys(patch).length) return
      options.write(patch)
    }
    throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior field resolvers did not converge.')
  }
  return { settle, start: () => watch(plan, settle, { immediate: true }) }
}
