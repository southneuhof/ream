import { shallowReactive, type ComputedRef, type InjectionKey } from 'vue'
import type { SchemaIssue } from '../contracts/results'
import type { FormDraftSnapshot } from './contracts'

export type FormPath = SchemaIssue['path']
export interface FormArrayContext {
  disabled: ComputedRef<boolean>
  id: (path: FormPath) => string
  issue: (path: FormPath) => string | undefined
  touch: (path: FormPath) => void
  setError: (path: FormPath, message: string | undefined) => void
  update: (field: string, rows: readonly object[], previousIndices: readonly (number | null)[], changedIndex?: number) => void
}
export const formArrayContextKey: InjectionKey<FormArrayContext> = Symbol('Form array fields')

export function plainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

export function copyValue(value: unknown): unknown {
  if (value instanceof Date) return new Date(value.getTime())
  if (Array.isArray(value)) return value.map(copyValue)
  if (!plainRecord(value)) return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyValue(item)]))
}

export const snapshotDraft = <TInput extends object>(value: object) => copyValue(value) as FormDraftSnapshot<TInput>

export function equalValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime()
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((item, index) => equalValue(item, right[index]))
  if (!plainRecord(left) || !plainRecord(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every((key) => Object.hasOwn(right, key) && equalValue(left[key], right[key]))
}

export function mergeInputValues(keys: readonly string[], sources: readonly (object | undefined)[]): Record<string, unknown> {
  const merged = Object.assign(Object.create(null) as Record<string, unknown>, ...sources)
  return Object.fromEntries(keys.filter((key) => Object.hasOwn(merged, key)).map((key) => [key, copyValue(merged[key])]))
}

export interface RuntimeBinding {
  keys: readonly string[]
  read: (draft: Readonly<Record<string, unknown>>) => unknown
  write: (value: unknown) => unknown
}

type BindingTarget = { key: string; binding?: RuntimeBinding }
export const fieldKeys = (field: BindingTarget): readonly string[] => field.binding?.keys ?? [field.key]
export function fieldValue(field: BindingTarget, draft: Record<string, unknown>): unknown {
  return copyValue(field.binding ? field.binding.read(snapshotDraft(draft)) : draft[field.key])
}

export function fieldPatch(field: BindingTarget, value: unknown): Record<string, unknown> {
  const { key, binding } = field
  if (!binding) return { [key]: copyValue(value) }
  if (value == null) return Object.fromEntries(binding.keys.map((name) => [name, null]))
  const patch = binding.write(copyValue(value))
  if (!plainRecord(patch) || Object.keys(patch).length !== binding.keys.length || binding.keys.some((name) => !Object.hasOwn(patch, name))) {
    throw new Error(`[loom][FORM_BINDING_WRITE] Form field "${key}" binding.write must return exactly: ${binding.keys.join(', ')}.`)
  }
  return copyValue(patch) as Record<string, unknown>
}

export function arrayRowIndex(part: string | number | undefined): number | undefined {
  if (typeof part === 'string' && !/^(0|[1-9]\d*)$/.test(part)) return undefined
  const index = Number(part)
  return Number.isSafeInteger(index) && index >= 0 ? index : undefined
}

declare const outputType: unique symbol
export interface FormOutput<T> {
  readonly key: symbol
  readonly [outputType]?: T
}
export interface FormOutputs { get<T>(output: FormOutput<T>): T | undefined }
export interface FormPublisher { <T>(output: FormOutput<T>, value: NoInfer<T> | undefined): void }
export const defineFormOutput = <T>(): FormOutput<T> => ({ key: Symbol('form-output') })

export function createFormOutputs() {
  const values = shallowReactive(new Map<symbol, unknown>())
  const outputs: FormOutputs = { get: <T>(output: FormOutput<T>) => values.get(output.key) as T | undefined }
  const publish: FormPublisher = (output, value) => {
    if (value === undefined) values.delete(output.key)
    else values.set(output.key, copyValue(value))
  }
  return { outputs, publish, clear: () => values.clear() }
}
