import { computed, nextTick, watch, type Ref } from 'vue'
import type { SchemaIssue } from '../../contracts'
import type { FormDraftSnapshot } from '../../forms/contracts'
import { equalValue, snapshotDraft } from '../../forms/draft'
import { useFormDraft } from '../../forms/useFormDraft'
import type { QueryValues } from '../../query/client'
import { coerceQueryValues } from '../../query/namespace'
import type { SchemaParseResult } from '../../schemas'
import { collectionDefaults } from '../core/useCollection'
import type { ListFilterField, ListFilterFieldOption, ListFilters } from './contracts'

export interface FilterSlotProps<I extends object, O extends object> {
  draft: FormDraftSnapshot<I>; issues: readonly SchemaIssue[]; validating: boolean
  setValue: <K extends Extract<keyof I, string>>(key: K, value: I[K]) => void
  validate: () => Promise<SchemaParseResult<O> | undefined>; reset: () => Promise<void>
  setError: (key: Extract<keyof I, string>, message: string | undefined) => void
  errorFor: (key: Extract<keyof I, string>) => string | undefined
  touched: (key: Extract<keyof I, string>) => boolean; touch: (key: Extract<keyof I, string>) => void
  field: <K extends Extract<keyof I, string>>(key: K) => ListFilterField<I[K]>
}

const placeholderRenderers = new Set(['text', 'textarea', 'password', 'number', 'select', 'date', 'datetime', 'daterange', 'time', 'tag', 'lookup'])
const labelRenderers = new Set(['checkbox', 'switch'])

const filterOptions = (data: unknown): ListFilterFieldOption[] => !Array.isArray(data) ? [] : data.flatMap(item => {
  if (typeof item === 'string' || typeof item === 'number') return [{ id: String(item), label: String(item) }]
  const id = item && typeof item === 'object' ? (item.id ?? item.value) : null
  return id == null ? [] : [{ id: String(id), label: String(item.label ?? item.name ?? item.title ?? id) }]
})

export function useListFilters<Q extends object, I extends object, C extends object, O extends Partial<Q>>(
  definition: () => ListFilters<Q, I, C, O> | undefined, table: Ref<{ context?: C; defaultPageSize?: number }>,
  query: Ref<QueryValues>, replaceQuery: (values: QueryValues) => void,
) {
  const keys = computed(() => new Set<string>(definition()?.queryKeys))
  watch(keys, owned => { if (owned.has('page')) throw new Error('[loom][SURFACE_OPTION_INVALID] filters.queryKeys cannot include the reserved ListView query key "page".') }, { immediate: true, flush: 'sync' })
  const inline = computed(() => new Set<string>(definition()?.inlineKeys))
  const popoverKeys = computed(() => Object.keys(definition()?.fields ?? {}).filter(k => !inline.value.has(k)))
  const popoverKeySet = computed(() => new Set<string>(popoverKeys.value))
  const activeCount = computed(() => [...keys.value].filter(k => !inline.value.has(k) && query.value[k] !== undefined).length)
  const initial = definition()
  const draft = () => ({ ...definition()?.defaults, ...definition()?.toDraft(query.value) })
  const session = initial && useFormDraft({ definition: () => definition() ?? initial, initial: () => [draft()], context: () => table.value.context ?? ({} as C), disabled: () => false })

  let revision = 0
  let pending: readonly QueryValues[] | undefined
  const cancelValidation = () => { revision++ }
  watch(query, values => {
    cancelValidation()
    const echo = pending?.some(candidate => equalValue(values, candidate))
    pending = undefined
    if (!echo) session?.replaceBaseline([draft()])
  }, { deep: true })
  watch(definition, filters => { cancelValidation(); if (filters) session?.replaceBaseline([draft()], 'initialize') })

  async function apply(skipUnchanged = false) {
    if (!session || !definition()) return false
    const current = ++revision
    await nextTick()
    if (revision !== current) return false
    session.settle()
    const result = await session.validate()
    if (revision !== current) return false
    if (!result.success) {
      session.showIssues()
      return false
    }
    const next = { ...query.value }
    for (const k of keys.value) delete next[k]
    for (const [k, v] of Object.entries(result.data)) {
      if (!keys.value.has(k)) throw new Error(`[loom][SURFACE_OPTION_INVALID] ListView filter output key "${k}" is not declared in filters.queryKeys.`)
      if (v !== undefined) next[k] = v
    }
    if (skipUnchanged && equalValue(next, query.value)) return true
    next.page = 1
    pending = [next, coerceQueryValues(next, collectionDefaults(table.value.defaultPageSize))]
    replaceQuery(next)
    return true
  }

  async function reset(popoverOnly = false) {
    if (!session) return
    const defaults: Readonly<Record<string, unknown>> = definition()?.defaults ?? {}
    const targets = popoverOnly && inline.value.size ? popoverKeys.value : Object.keys(definition()?.fields ?? {})
    for (const k of targets) session.setValue(k, defaults[k])
    session.settle()
    await apply()
  }
  if (session) { watch(session.editVersion, () => apply(), { flush: 'sync' }); session.start() }

  const inlineError = computed(() => {
    const messages = (session?.issues.value ?? [])
      .filter(({ path: [key] }) => typeof key !== 'string' || !popoverKeySet.value.has(key))
      .map(issue => (issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
    return messages.length ? [...new Set(messages)].join('; ') : undefined
  })

  function field<K extends Extract<keyof I, string>>(key: K): ListFilterField<I[K]> {
    const control = session?.fieldFor(key)
    const label = control?.label ?? key
    const props = control?.props ?? {}
    const value = session?.controlValue(key) as I[K] | undefined
    const setValue = (next: I[K] | undefined) => session?.setValue(key, next)
    const error = session?.issueFor(key)
    const renderer = typeof control?.renderer === 'string' ? control.renderer : undefined
    const needsPlaceholder = !renderer || placeholderRenderers.has(renderer) || typeof props.placeholder === 'string'
    const needsLabel = renderer !== undefined && labelRenderers.has(renderer)
    return {
      key, label, value, setValue, error, props, touched: session?.touchedField(key) ?? false,
      input: {
        ...props,
        ...(needsLabel && !Object.hasOwn(props, 'label') ? { label } : {}),
        ...(needsPlaceholder ? { placeholder: typeof props.placeholder === 'string' && props.placeholder ? props.placeholder : label } : {}),
        'aria-label': label,
        modelValue: value,
        'onUpdate:modelValue': setValue,
        error,
      },
      options: filterOptions(props.data),
    }
  }

  const empty = snapshotDraft<I>({})
  const slotProps = computed<FilterSlotProps<I, O>>(() => ({
    draft: session?.draft.value ?? empty, issues: session?.issues.value ?? [], validating: session?.validating.value ?? false,
    setValue: (k, v) => session?.setValue(k, v), validate: async () => session?.validate(), reset: () => reset(),
    setError: (k, m) => session?.setControlError(k, m), errorFor: k => session?.issueFor(k),
    touched: k => session?.touchedField(k) ?? false, touch: k => session?.touch(k), field,
  }))
  return { session, slotProps, popoverKeys, activeCount, inlineError, cancelValidation, apply, reset }
}
