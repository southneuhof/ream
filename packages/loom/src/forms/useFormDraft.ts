import { computed, markRaw, onScopeDispose, ref, shallowRef, toRaw, useId, watch } from 'vue'
import { resolveLabel } from '../contracts/labels'
import type { SchemaIssue } from '../contracts/results'
import { useRendererRegistry } from '../renderers/registry'
import type { SchemaParseResult } from '../schemas/contracts'
import { createSchemaRuntime } from '../schemas/schemaRuntime'
import { createDerivedRuntime, type RuntimeField } from './behavior'
import type { FormDefinition, FormFieldContext, FormInput, FormValidationTrigger } from './contracts'
import { arrayRowIndex, copyValue, plainRecord, createFormOutputs, equalValue, fieldKeys, fieldPatch, fieldValue, mergeInputValues, snapshotDraft, type FormArrayContext, type FormPath, type RuntimeBinding } from './draft'

type Issue = SchemaIssue & { source: 'control' | 'schema' | 'server' }
const pathKey = (path: FormPath) => JSON.stringify(path)
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Validation failed unexpectedly.'
const cleanState = (values: Record<string, unknown>) => ({ values, errors: [] as Issue[], touched: [] as FormPath[] })

export function useFormDraft<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(options: {
  definition: () => FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>
  context: () => TContext
  initial: () => readonly (object | undefined)[]
  disabled: () => boolean
  blurEnabled?: () => boolean
  onInvalidate?: () => void
}) {
  const registry = useRendererRegistry('form')
  const definition = computed(options.definition)
  const schema = computed(() => definition.value.schema)
  const runtime = computed(() => createSchemaRuntime(schema.value))
  const publications = createFormOutputs()
  const outputGeneration = ref(0)
  const formId = `form-${useId()}`
  const loaders = new Map<string, { load: Function; forward: (...args: unknown[]) => unknown }>()
  type Input = FormInput<TInput> & { binding?: RuntimeBinding }
  type Entry = Input | ((scope: FormFieldContext<TInput, TContext>) => Input)
  const entries = computed(() => Object.entries(definition.value.fields) as [TKeys, Entry][])

  function resolve(values: Record<string, unknown>, retainLoaders = true): RuntimeField<TInput, TKeys>[] {
    let scope: FormFieldContext<TInput, TContext> | undefined
    const generation = outputGeneration.value
    const owners = new Map<string, string>()
    return entries.value.map(([key, entry]) => {
      const input = typeof entry === 'function' ? entry(scope ??= {
        draft: snapshotDraft(values), context: options.context(), outputs: publications.outputs,
        publish: (output, value) => { if (generation === outputGeneration.value) publications.publish(output, value) },
      }) : entry
      const { renderer, binding } = input
      if (!renderer) throw new Error(`[loom][INPUT_RENDERER_REQUIRED] Form field "${key}" needs an explicit renderer.`)
      if (typeof renderer === 'string') registry.require(renderer)
      if (binding && (!Array.isArray(binding.keys) || !binding.keys.length || typeof binding.read !== 'function' || typeof binding.write !== 'function')) {
        throw new Error(`[loom][FORM_BINDING_WRITE] Form field "${key}" needs binding keys, read, and write.`)
      }
      const keys = fieldKeys({ key, binding })
      for (const name of keys) {
        if (!runtime.value.inputKeys.includes(name)) throw new Error(`[loom][FORM_FIELD_UNKNOWN] Form field "${key}" targets "${name}", which is not in the schema input.`)
        if (owners.has(name)) throw new Error(`[loom][FORM_BINDING_OVERLAP] Form fields "${owners.get(name)}" and "${key}" both write "${name}".`)
        owners.set(name, key)
      }
      const props: Record<string, unknown> = { ...input.props }
      if (retainLoaders && typeof entry === 'function') for (const role of ['load', 'loadDetail']) {
        const load = props[role]
        if (typeof load !== 'function') continue
        const name = JSON.stringify([key, role])
        let loader = loaders.get(name)
        if (!loader) {
          const state = { load, forward: (...args: unknown[]) => Reflect.apply(state.load, undefined, args) }
          loader = state
          loaders.set(name, state)
        } else loader.load = load
        props[role] = loader.forward
      }
      return {
        ...input, key, props, renderer: typeof renderer === 'string' ? renderer : markRaw(toRaw(renderer)),
        label: resolveLabel(key, input.label, definition.value.labels), visible: input.visible !== false,
        required: input.required ?? keys.some((name) => runtime.value.requiredKeys.has(name)),
      }
    })
  }

  function defaultsFor(sources: readonly (object | undefined)[]) {
    const seed = mergeInputValues(runtime.value.inputKeys, sources)
    return Object.assign(Object.create(null) as Record<string, unknown>, ...resolve(seed)
      .filter((field) => Object.hasOwn(field, 'initialValue') && !fieldKeys(field).some((key) => Object.hasOwn(seed, key)))
      .map((field) => fieldPatch(field, typeof field.initialValue === 'function' ? field.initialValue() : field.initialValue)))
  }

  const initial = options.initial()
  let defaults = defaultsFor(initial)
  const baseline = shallowRef(mergeInputValues(runtime.value.inputKeys, [defaults, ...initial]))
  const state = shallowRef(cleanState(baseline.value))
  const values = computed(() => state.value.values)
  const draft = computed(() => snapshotDraft<TInput>(values.value))
  const fields = computed(() => resolve(values.value))
  const fieldMap = computed(() => new Map(fields.value.map((field): [string, typeof field] => [field.key, field])))
  const owners = computed(() => new Map(fields.value.flatMap((field) => fieldKeys(field).map((key) => [key, field.key] as const))))
  const visibleFields = computed(() => fields.value.filter((field) => field.visible))
  const visibleKeys = computed(() => new Set<string>(visibleFields.value.map((field) => field.key)))
  const edited = new Set<string>()
  const generations = shallowRef(new Map<string, number>())
  const attempted = ref(false)
  const editVersion = ref(0)
  const validation = shallowRef<{ controller: AbortController; paths: Set<string> }>()

  function invalidate() {
    validation.value?.controller.abort()
    validation.value = undefined
    options.onInvalidate?.()
  }
  function clearOutputs() {
    outputGeneration.value += 1
    publications.clear()
  }

  function replaceBaseline(sources: readonly (object | undefined)[], mode: 'replace' | 'unedited' | 'initialize' | 'controlled' = 'replace') {
    if (mode === 'initialize') defaults = defaultsFor(sources)
    const next = mergeInputValues(runtime.value.inputKeys, [defaults, ...sources])
    baseline.value = next
    if (mode === 'unedited') {
      const merged = { ...next }
      for (const key of edited) {
        if (Object.hasOwn(values.value, key)) merged[key] = values.value[key]
        else Reflect.deleteProperty(merged, key)
      }
      state.value = { ...state.value, values: merged }
    } else {
      const previous = state.value
      const changed = mode === 'controlled' ? new Set(fields.value.filter((field) =>
        !equalValue(fieldValue(field, previous.values), fieldValue(field, next)),
      ).map((field) => String(field.key))) : undefined
      state.value = changed ? {
        values: next,
        errors: previous.errors.filter((issue) => issue.source === 'control' && !changed.has(String(issue.path[0]))),
        touched: previous.touched.filter(([key]) => !changed.has(String(key))),
      } : cleanState(next)
      edited.clear()
      if (!state.value.errors.length) attempted.value = false
    }
    invalidate()
  }

  function reset() {
    const controls = new Set(state.value.errors.filter(({ source }) => source === 'control').map(({ path: [key] }) => String(key)))
    const next = new Map(generations.value)
    for (const key of controls) next.set(key, (next.get(key) ?? 0) + 1)
    generations.value = next
    clearOutputs()
    state.value = cleanState(baseline.value)
    edited.clear()
    attempted.value = false
    invalidate()
  }

  const touchedPath = (path: FormPath) => state.value.touched.some((item) => pathKey(item) === pathKey(path))
  function applyPatch(patch: Record<string, unknown>, next: typeof state.value) {
    const changed = Object.entries(patch).some(([key, value]) => !equalValue(values.value[key], value))
    state.value = changed ? { ...next, values: { ...values.value, ...patch } } : next
    invalidate()
    if (changed) editVersion.value += 1
  }

  function write(patch: Record<string, unknown>, controlKeys: readonly string[], derived = false) {
    const keys = Object.keys(patch)
    for (const key of keys) {
      if (derived) edited.delete(key)
      else edited.add(key)
    }
    const errors = state.value.errors.filter(({ source, path }) => {
      const key = String(path[0])
      if (source === 'control') return path.length !== 1 || !controlKeys.includes(key)
      return source !== 'server' || !keys.includes(key) || equalValue(values.value[key], patch[key])
    })
    applyPatch(patch, { ...state.value, errors })
  }

  function setValue(key: string, value: unknown) {
    const field = fieldMap.value.get(key)
    if (field?.behavior?.derived) return
    if (!field && !runtime.value.inputKeys.includes(key)) throw new Error(`[loom][FORM_FIELD_UNKNOWN] Form field "${key}" is not in the schema input.`)
    write(fieldPatch(field ?? { key }, value), [key])
  }

  const effects = createDerivedRuntime({
    fields: () => fields.value, draft: () => values.value,
    context: () => options.context() as Readonly<Record<string, unknown>>,
    write: (patch) => write(patch, Object.keys(patch).map((key) => owners.value.get(key) ?? key), true),
  })

  const issues = computed(() => state.value.errors.flatMap(({ source, ...issue }) => {
    const [name, row, ...rest] = issue.path
    const key = source !== 'control' && typeof name === 'string' ? owners.value.get(name) ?? name : name
    const index = typeof key === 'string' && fieldMap.value.get(key)?.renderer === 'table' ? arrayRowIndex(row) : undefined
    const path = source !== 'control' && index !== undefined ? [key!, index, ...rest]
      : key !== name && key !== undefined ? [key, row, ...rest].filter((part) => part !== undefined) : issue.path
    if (source === 'control' && !visibleKeys.value.has(String(key))) return []
    if (key !== undefined && !attempted.value && !touchedPath(path) && !touchedPath([key])) return []
    return [{ ...issue, path }]
  }))

  function setIssues(source: Issue['source'], entries: readonly SchemaIssue[]) {
    const unique = new Map(entries.map((issue) => [JSON.stringify([issue.path, issue.message, issue.kind]), { ...issue, path: [...issue.path], source }]))
    state.value = { ...state.value, errors: [...state.value.errors.filter((issue) => issue.source !== source), ...unique.values()] }
  }
  function setControlError(path: FormPath, message: string | undefined) {
    if (!fieldMap.value.has(String(path[0]))) throw new Error(`[loom][FORM_FIELD_UNKNOWN] Form field "${path.join('.')}" is not selected.`)
    const matches = (issue: Issue) => issue.source === 'control' && pathKey(issue.path) === pathKey(path)
    if (state.value.errors.find(matches)?.message === message) return
    const errors = state.value.errors.filter((issue) => !matches(issue))
    if (message !== undefined) errors.push({ source: 'control', path: [...path], message })
    state.value = { ...state.value, errors }
    invalidate()
  }

  watch(visibleKeys, (current, previous) => {
    const errors = state.value.errors.filter(({ source, path: [key] }) => source !== 'control' || !previous.has(String(key)) || current.has(String(key)))
    if (errors.length !== state.value.errors.length) state.value = { ...state.value, errors }
  }, { flush: 'post' })

  async function validate(trigger: FormValidationTrigger = 'submit', field?: string, overrides?: object): Promise<SchemaParseResult<TOutput>> {
    validation.value?.controller.abort()
    const controller = new AbortController()
    const signal = controller.signal
    const validators = (definition.value.validators ?? []).filter(({ triggers }) => (triggers ?? ['submit']).includes(trigger))
    const paths = new Set(validators.flatMap(({ path }) => path?.length ? [String(path[0])] : []))
    if (field !== undefined) paths.add(field)
    validation.value = { controller, paths }
    let result: SchemaParseResult<TOutput>
    try {
      const current = values.value
      const snapshot = overrides === undefined ? current : { ...current, ...copyValue(overrides) as object }
      const configured = snapshot === current ? fields.value : resolve(snapshot, false)
      const visible = configured.filter((input) => input.visible)
      const controls = state.value.errors.flatMap(({ source, ...issue }) =>
        source === 'control' && visible.some(({ key }) => key === issue.path[0]) ? [issue] : [])
      if (controls.length) {
        setIssues('schema', [])
        return { success: false, issues: controls }
      }
      const omit = new Set((snapshot === current ? configured : [...fields.value, ...configured]).flatMap(fieldKeys))
      for (const input of visible) fieldKeys(input).forEach((key) => omit.delete(key))
      const candidate = Object.fromEntries(runtime.value.inputKeys.filter((key) => Object.hasOwn(snapshot, key) && !omit.has(key)).map((key) => [key, copyValue(snapshot[key])]))
      const parsed = await runtime.value.parseAsync(candidate)
      result = parsed
      if (parsed.success && !signal.aborted && validators.length) {
        const scope = { data: parsed.data, draft: snapshotDraft<TInput>(snapshot), initial: snapshotDraft<TInput>(baseline.value), context: options.context(), field, signal }
        const errors = (await Promise.all(validators.map(async (validator) => {
          try {
            const issue = await validator.validate(scope)
            return issue === undefined ? [] : [issue].flat()
          } catch (error) {
            return [{ path: validator.path ?? [], message: messageOf(error), kind: 'operational' as const }]
          }
        }))).flat()
        if (errors.length) result = { success: false, issues: errors }
      }
    } catch (error) {
      result = { success: false, issues: [{ path: [], message: messageOf(error), kind: 'operational' }] }
    } finally {
      if (validation.value?.controller === controller) validation.value = undefined
    }
    if (signal.aborted) return { success: false, issues: [] }
    setIssues('schema', result.success ? [] : result.issues)
    return result
  }
  function touch(path: FormPath) {
    if (!touchedPath(path)) state.value = { ...state.value, touched: [...state.value.touched, path] }
    effects.settle()
    if (options.blurEnabled?.() !== false) void validate('blur', String(path[0]))
  }

  const controlValue = (key: string) => fieldValue(fieldMap.value.get(key) ?? { key }, values.value)
  const arrayFields: FormArrayContext = {
    disabled: computed(options.disabled),
    id: (path) => `${formId}-field-${path.map((part) => String(part).replaceAll('%', '%25').replaceAll('.', '%2E')).join('.')}`,
    issue: (path) => issues.value.find((issue) => pathKey(issue.path) === pathKey(path))?.message,
    touch, setError: setControlError,
    update(key, rows, previousIndices, changedIndex) {
      const field = fieldMap.value.get(key)
      if (!field || field.behavior?.derived) return
      const previous = controlValue(key)
      const oldRow = changedIndex !== undefined && Array.isArray(previous) ? previous[changedIndex] : undefined
      const newRow = changedIndex !== undefined ? rows[changedIndex] : undefined
      const patch = fieldPatch(field, rows)
      const keys = Object.keys(patch)
      function remap(path: FormPath) {
        const [name, row] = path
        if (name !== key && !keys.includes(String(name))) return path
        const previousIndex = arrayRowIndex(row)
        if (previousIndex === undefined) return path
        const index = previousIndices.indexOf(previousIndex)
        return index < 0 ? undefined : [name!, index, ...path.slice(2)]
      }
      const errors = state.value.errors.flatMap((issue) => {
        const path = remap(issue.path)
        if (!path) return []
        const [name, index, member] = path
        const changed = (name === key || keys.includes(String(name))) && index === changedIndex
          && member !== undefined && plainRecord(oldRow) && newRow && !equalValue(Reflect.get(oldRow, member), Reflect.get(newRow, member))
        return changed ? [] : [{ ...issue, path }]
      })
      const touched = state.value.touched.map(remap).filter((path) => path !== undefined)
      keys.forEach((name) => edited.add(name))
      applyPatch(patch, { ...state.value, errors, touched })
    },
  }

  onScopeDispose(() => { validation.value?.controller.abort(); clearOutputs() })

  return {
    draft, values, fields, visibleFields, visibleKeys, issues, formId, arrayFields, editVersion,
    dirty: computed(() => !equalValue(values.value, baseline.value)), validating: computed(() => validation.value !== undefined),
    outputs: publications.outputs, inputKeys: computed(() => runtime.value.inputKeys), ...effects,
    clearOutputs, replaceBaseline, reset, validate, setValue, controlValue,
    fieldFor: (key: string) => fieldMap.value.get(key),
    touch: (key: string) => touch([key]), touchedField: (key: string) => touchedPath([key]),
    validatingField: (key: string) => {
      const paths = validation.value?.paths
      return Boolean(paths && (paths.has(key) || fieldKeys(fieldMap.value.get(key) ?? { key }).some((name) => paths.has(name))))
    },
    issueFor: (key: string) => issues.value.find((issue) => issue.path[0] === key)?.message,
    setControlError: (key: string, message: string | undefined) => setControlError([key], message),
    setServerIssues: (issues: readonly SchemaIssue[]) => setIssues('server', issues),
    controlGeneration: (key: string) => generations.value.get(key) ?? 0,
    showIssues: () => { attempted.value = true },
  }
}
