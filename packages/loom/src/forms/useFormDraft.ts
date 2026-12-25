import { computed, markRaw, onScopeDispose, ref, shallowRef, toRaw, useId, watch } from 'vue'
import { resolveLabel, type SchemaIssue } from '../contracts'
import { useRendererRegistry } from '../renderers/registry'
import { createSchemaRuntime, type SchemaParseResult } from '../schemas'
import { createDerivedRuntime, type RuntimeField } from './behavior'
import type { FormDefinition, FormFieldContext, FormInput, FormValidationTrigger } from './contracts'
import { arrayRowIndex, copyValue, equalValue, fieldKeys, fieldPatch, fieldValue, mergeInputValues, plainRecord, snapshotDraft, type FormArrayContext, type FormPath, type RuntimeBinding } from './draft'

type Issue = SchemaIssue & { source: 'control' | 'schema' | 'server' }
const pathKey = (path: FormPath) => JSON.stringify(path)
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Validation failed unexpectedly.')

export function useFormDraft<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(options: {
  definition: () => FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>; context: () => TContext
  initial: () => readonly (object | undefined)[]; disabled: () => boolean; blurEnabled?: () => boolean; onInvalidate?: () => void
}) {
  const registry = useRendererRegistry('form')
  const definition = computed(options.definition)
  const runtime = computed(() => createSchemaRuntime(definition.value.schema))
  const formId = `form-${useId()}`
  const loaders = new Map<string, { load: Function; forward: (...args: unknown[]) => unknown }>()
  type Entry = (FormInput<TInput> & { binding?: RuntimeBinding }) | ((scope: FormFieldContext<TInput, TContext>) => FormInput<TInput> & { binding?: RuntimeBinding })

  function resolve(readValues: () => Record<string, unknown>, retainLoaders = true) {
    let scope: FormFieldContext<TInput, TContext> | undefined
    const owners = new Map<string, RuntimeField<TInput, TKeys>>()
    const byKey = new Map<string, RuntimeField<TInput, TKeys>>()
    const fields = (Object.entries(definition.value.fields) as [TKeys, Entry][]).map(([key, entry]) => {
      const input = typeof entry === 'function' ? entry(scope ??= { draft: snapshotDraft(readValues()), context: options.context() }) : entry
      if (typeof input.renderer === 'string') registry.require(input.renderer)
      const keys = fieldKeys({ key, binding: input.binding })
      const props: Record<string, unknown> = { ...input.props }
      if (retainLoaders && typeof entry === 'function') for (const role of ['load', 'loadDetail']) {
        const fn = props[role]
        if (typeof fn !== 'function') continue
        const id = `${key}:${role}`
        const slot = loaders.get(id) ?? (() => { const s = { load: fn, forward: (...a: unknown[]) => Reflect.apply(s.load, undefined, a) }; loaders.set(id, s); return s })()
        slot.load = fn; props[role] = slot.forward
      }
      const field: RuntimeField<TInput, TKeys> = {
        ...input, key, props, renderer: typeof input.renderer === 'string' ? input.renderer : markRaw(toRaw(input.renderer)),
        label: resolveLabel(key, input.label, definition.value.labels), visible: input.visible !== false,
        required: input.required ?? keys.some(n => runtime.value.requiredKeys.has(n)),
      }
      byKey.set(key, field); keys.forEach(n => owners.set(n, field))
      return field
    })
    const visibleFields = fields.filter(f => f.visible)
    return { fields, byKey, owners, visibleFields, visibleKeys: new Set<string>(visibleFields.map(f => f.key)) }
  }

  const defaultsFor = (sources: readonly (object | undefined)[]) => {
    const seed = mergeInputValues(runtime.value.inputKeys, sources)
    return Object.assign(Object.create(null) as Record<string, unknown>, ...resolve(() => seed).fields
      .filter(f => Object.hasOwn(f, 'initialValue') && !fieldKeys(f).some(k => Object.hasOwn(seed, k)))
      .map(f => fieldPatch(f, typeof f.initialValue === 'function' ? f.initialValue() : f.initialValue)))
  }

  const initial = options.initial()
  let defaults = defaultsFor(initial)
  const baseline = shallowRef(mergeInputValues(runtime.value.inputKeys, [defaults, ...initial]))
  const values = shallowRef<Record<string, unknown>>(baseline.value)
  const errors = shallowRef<Issue[]>([])
  const touched = shallowRef(new Map<string, FormPath>())
  const resolved = computed(() => resolve(() => values.value))
  const fields = computed(() => resolved.value.fields)
  const visibleFields = computed(() => resolved.value.visibleFields)
  const visibleKeys = computed(() => resolved.value.visibleKeys)
  const fieldFor = (key: string) => resolved.value.byKey.get(key)
  const ownerKey = (key: string) => resolved.value.owners.get(key)?.key ?? key
  const edited = new Set<string>()
  const generations = shallowRef(new Map<string, number>())
  const attempted = ref(false)
  const editVersion = ref(0)
  const validation = shallowRef<{ controller: AbortController; paths: Set<string> }>()
  const touchedPath = (path: FormPath) => touched.value.has(pathKey(path))
  const invalidate = () => { validation.value?.controller.abort(); validation.value = undefined; options.onInvalidate?.() }

  function replaceBaseline(sources: readonly (object | undefined)[], mode: 'replace' | 'unedited' | 'initialize' | 'controlled' = 'replace') {
    if (mode === 'initialize') defaults = defaultsFor(sources)
    const next = mergeInputValues(runtime.value.inputKeys, [defaults, ...sources])
    baseline.value = next
    if (mode === 'unedited') {
      const merged = { ...next }
      for (const k of edited) Object.hasOwn(values.value, k) ? (merged[k] = values.value[k]) : Reflect.deleteProperty(merged, k)
      values.value = merged
    } else {
      if (mode === 'controlled') {
        const changed = new Set(fields.value.filter(f => !equalValue(fieldValue(f, values.value), fieldValue(f, next))).map(f => String(f.key)))
        errors.value = errors.value.filter(i => i.source === 'control' && !changed.has(String(i.path[0])))
        touched.value = new Map([...touched.value].filter(([, [k]]) => !changed.has(String(k))))
      } else { errors.value = []; touched.value = new Map() }
      values.value = next; edited.clear()
      if (!errors.value.length) attempted.value = false
    }
    invalidate()
  }

  function reset() {
    const next = new Map(generations.value)
    for (const k of new Set(errors.value.filter(i => i.source === 'control').map(i => String(i.path[0])))) next.set(k, (next.get(k) ?? 0) + 1)
    generations.value = next; values.value = baseline.value; errors.value = []; touched.value = new Map(); edited.clear(); attempted.value = false; invalidate()
  }

  function commitPatch(patch: Record<string, unknown>) {
    const changed = Object.entries(patch).some(([k, v]) => !equalValue(values.value[k], v))
    if (changed) values.value = { ...values.value, ...patch }
    invalidate()
    if (changed) editVersion.value += 1
  }

  function write(patch: Record<string, unknown>, controlKeys: readonly string[], derived = false) {
    const keys = Object.keys(patch)
    keys.forEach(k => (derived ? edited.delete(k) : edited.add(k)))
    errors.value = errors.value.filter(({ source, path }) => {
      const k = String(path[0])
      return source === 'control' ? path.length !== 1 || !controlKeys.includes(k) : source !== 'server' || !keys.includes(k) || equalValue(values.value[k], patch[k])
    })
    commitPatch(patch)
  }

  const setValue = (key: string, value: unknown) => { const f = fieldFor(key); if (!f?.behavior?.derived) write(fieldPatch(f ?? { key }, value), [key]) }
  const effects = createDerivedRuntime({
    resolved, draft: () => values.value, context: () => options.context() as Readonly<Record<string, unknown>>,
    write: patch => write(patch, Object.keys(patch).map(ownerKey), true),
  })

  const visibleIssues = computed(() => {
    const all: SchemaIssue[] = []; const byField = new Map<string, string>(); const byPath = new Map<string, string>()
    for (const { source, ...issue } of errors.value) {
      const [name, row, ...rest] = issue.path
      const key = source !== 'control' && typeof name === 'string' ? ownerKey(name) : name
      const index = typeof key === 'string' && fieldFor(key)?.renderer === 'table' ? arrayRowIndex(row) : undefined
      const path = source !== 'control' && index !== undefined ? [key!, index, ...rest]
        : key !== name && key !== undefined ? [key, row, ...rest].filter(p => p !== undefined) : issue.path
      const id = pathKey(path)
      if ((source === 'control' && !visibleKeys.value.has(String(key))) || (key !== undefined && !attempted.value && !touched.value.has(id) && !touchedPath([key]))) continue
      all.push({ ...issue, path })
      if (typeof path[0] === 'string' && !byField.has(path[0])) byField.set(path[0], issue.message)
      if (!byPath.has(id)) byPath.set(id, issue.message)
    }
    return { all, byField, byPath }
  })

  const setIssues = (source: Issue['source'], list: readonly SchemaIssue[]) => {
    const unique = new Map(list.map(i => [JSON.stringify([i.path, i.message, i.kind]), { ...i, path: [...i.path], source }]))
    errors.value = [...errors.value.filter(i => i.source !== source), ...unique.values()]
  }
  function setControlError(path: FormPath, message: string | undefined) {
    const id = pathKey(path)
    const match = (i: Issue) => i.source === 'control' && pathKey(i.path) === id
    if (errors.value.find(match)?.message === message) return
    const next = errors.value.filter(i => !match(i))
    if (message !== undefined) next.push({ source: 'control', path: [...path], message })
    errors.value = next; invalidate()
  }
  watch(visibleKeys, (current, previous) => {
    const next = errors.value.filter(({ source, path: [k] }) => source !== 'control' || !previous.has(String(k)) || current.has(String(k)))
    if (next.length !== errors.value.length) errors.value = next
  }, { flush: 'post' })

  async function validate(trigger: FormValidationTrigger = 'submit', field?: string, overrides?: object): Promise<SchemaParseResult<TOutput>> {
    validation.value?.controller.abort()
    const controller = new AbortController(); const { signal } = controller
    const validators = (definition.value.validators ?? []).filter(({ triggers }) => (triggers ?? ['submit']).includes(trigger))
    const paths = new Set(validators.flatMap(({ path }) => (path?.length ? [String(path[0])] : [])))
    if (field !== undefined) paths.add(field)
    validation.value = { controller, paths }
    let result: SchemaParseResult<TOutput>
    try {
      const snapshot = overrides === undefined ? values.value : { ...values.value, ...(copyValue(overrides) as object) }
      const { visibleKeys: currentVisible, owners } = snapshot === values.value ? resolved.value : resolve(() => snapshot, false)
      const controls = errors.value.flatMap(({ source, ...issue }) => (source === 'control' && currentVisible.has(String(issue.path[0])) ? [issue] : []))
      if (controls.length) { setIssues('schema', []); return { success: false, issues: controls } }
      result = await runtime.value.parseAsync(mergeInputValues(runtime.value.inputKeys.filter(k => owners.get(k)?.visible ?? !resolved.value.owners.has(k)), [snapshot]))
      if (result.success && !signal.aborted && validators.length) {
        const scope = { data: result.data, draft: snapshotDraft<TInput>(snapshot), initial: snapshotDraft<TInput>(baseline.value), context: options.context(), field, signal }
        const failed = (await Promise.all(validators.map(async v => {
          try { const issue = await v.validate(scope); return issue === undefined ? [] : [issue].flat() }
          catch (error) { return [{ path: v.path ?? [], message: messageOf(error), kind: 'operational' as const }] }
        }))).flat()
        if (failed.length) result = { success: false, issues: failed }
      }
    } catch (error) { result = { success: false, issues: [{ path: [], message: messageOf(error), kind: 'operational' }] } }
    finally { if (validation.value?.controller === controller) validation.value = undefined }
    if (signal.aborted) return { success: false, issues: [] }
    setIssues('schema', result.success ? [] : result.issues)
    return result
  }

  function touch(path: FormPath) {
    if (!touchedPath(path)) touched.value = new Map(touched.value).set(pathKey(path), path)
    effects.settle()
    if (options.blurEnabled?.() !== false) void validate('blur', String(path[0]))
  }

  const arrayFields: FormArrayContext = {
    disabled: computed(options.disabled),
    id: path => `${formId}-field-${path.map(p => String(p).replaceAll('%', '%25').replaceAll('.', '%2E')).join('.')}`,
    issue: path => visibleIssues.value.byPath.get(pathKey(path)), touch, setError: setControlError,
    update(key, rows, previousIndices, changedIndex) {
      const field = fieldFor(key)
      if (!field || field.behavior?.derived) return
      const previous = fieldValue(field, values.value)
      const oldRow = changedIndex !== undefined && Array.isArray(previous) ? previous[changedIndex] : undefined
      const newRow = changedIndex !== undefined ? rows[changedIndex] : undefined
      const patch = fieldPatch(field, rows); const keys = Object.keys(patch)
      const remap = (path: FormPath) => {
        const [name, row] = path
        const prevIndex = name === key || keys.includes(String(name)) ? arrayRowIndex(row) : undefined
        if (prevIndex === undefined) return path
        const index = previousIndices.indexOf(prevIndex)
        return index < 0 ? undefined : [name!, index, ...path.slice(2)]
      }
      errors.value = errors.value.flatMap(issue => {
        const path = remap(issue.path)
        if (!path) return []
        const [name, index, member] = path
        return (name === key || keys.includes(String(name))) && index === changedIndex && member !== undefined
          && plainRecord(oldRow) && newRow && !equalValue(Reflect.get(oldRow, member), Reflect.get(newRow, member)) ? [] : [{ ...issue, path }]
      })
      const nextTouched = new Map<string, FormPath>()
      for (const path of touched.value.values()) { const next = remap(path); if (next) nextTouched.set(pathKey(next), next) }
      touched.value = nextTouched; keys.forEach(n => edited.add(n)); commitPatch(patch)
    },
  }

  onScopeDispose(() => validation.value?.controller.abort())
  return {
    draft: computed(() => snapshotDraft<TInput>(values.value)), values, fields, visibleFields, visibleKeys,
    issues: computed(() => visibleIssues.value.all), formId, arrayFields, editVersion,
    dirty: computed(() => !equalValue(values.value, baseline.value)), validating: computed(() => validation.value !== undefined),
    inputKeys: computed(() => runtime.value.inputKeys), ...effects, replaceBaseline, reset, validate, setValue, fieldFor,
    controlValue: (key: string) => fieldValue(fieldFor(key) ?? { key }, values.value),
    touch: (key: string) => touch([key]), touchedField: (key: string) => touchedPath([key]),
    validatingField: (key: string) => Boolean(validation.value?.paths && (validation.value.paths.has(key) || fieldKeys(fieldFor(key) ?? { key }).some(n => validation.value!.paths.has(n)))),
    issueFor: (key: string) => visibleIssues.value.byField.get(key), setControlError: (key: string, message: string | undefined) => setControlError([key], message),
    setServerIssues: (issues: readonly SchemaIssue[]) => setIssues('server', issues), controlGeneration: (key: string) => generations.value.get(key) ?? 0,
    showIssues: () => { attempted.value = true },
  }
}
