import type { ComputedRef, InjectionKey } from 'vue'
import type { SchemaIssue } from '../contracts'
import type { FormDraftSnapshot } from './contracts'

export type FormPath = SchemaIssue['path']
export interface FormArrayContext {
  disabled: ComputedRef<boolean>; id: (path: FormPath) => string; issue: (path: FormPath) => string | undefined
  touch: (path: FormPath) => void; setError: (path: FormPath, message: string | undefined) => void
  update: (field: string, rows: readonly object[], previousIndices: readonly (number | null)[], changedIndex?: number) => void
}
export const formArrayContextKey: InjectionKey<FormArrayContext> = Symbol('Form array fields')
export interface RuntimeBinding { keys: readonly string[]; read: (draft: Readonly<Record<string, unknown>>) => unknown; write: (value: unknown) => unknown }
type BindingTarget = { key: string; binding?: RuntimeBinding }

export function plainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}
export function copyValue(value: unknown): unknown {
  if (value instanceof Date) return new Date(value.getTime())
  if (Array.isArray(value)) return value.map(copyValue)
  return plainRecord(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copyValue(v)])) : value
}
export const snapshotDraft = <TInput extends object>(value: object) => copyValue(value) as FormDraftSnapshot<TInput>
export function equalValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime()
  if (Array.isArray(left) && Array.isArray(right)) return left.length === right.length && left.every((v, i) => equalValue(v, right[i]))
  if (!plainRecord(left) || !plainRecord(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every(k => Object.hasOwn(right, k) && equalValue(left[k], right[k]))
}
export function mergeInputValues(keys: readonly string[], sources: readonly (object | undefined)[]): Record<string, unknown> {
  const merged = Object.assign(Object.create(null) as Record<string, unknown>, ...sources)
  return Object.fromEntries(keys.filter(k => Object.hasOwn(merged, k)).map(k => [k, copyValue(merged[k])]))
}
export const fieldKeys = (field: BindingTarget): readonly string[] => field.binding?.keys ?? [field.key]
export const fieldValue = (field: BindingTarget, draft: Record<string, unknown>): unknown =>
  copyValue(field.binding ? field.binding.read(snapshotDraft(draft)) : draft[field.key])
export const fieldPatch = (field: BindingTarget, value: unknown): Record<string, unknown> =>
  !field.binding ? { [field.key]: copyValue(value) }
    : value == null ? Object.fromEntries(field.binding.keys.map(name => [name, null]))
      : copyValue(field.binding.write(copyValue(value))) as Record<string, unknown>
export function arrayRowIndex(part: string | number | undefined): number | undefined {
  if (typeof part === 'string' && !/^(0|[1-9]\d*)$/.test(part)) return undefined
  const index = Number(part)
  return Number.isSafeInteger(index) && index >= 0 ? index : undefined
}
