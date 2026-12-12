import type { LabelDictionary } from '../contracts/labels'
import type { SharedField } from './operations'

export function resourceFields<R extends object, T extends object>(
  shared: Readonly<Record<string, SharedField<R>>> | undefined,
  selection: readonly string[] | Readonly<Record<string, T>>,
  presetFor: (field: SharedField<R>) => T | undefined,
  labels?: LabelDictionary,
) {
  const entries: readonly (readonly [string, T | undefined])[] = Array.isArray(selection)
    ? selection.map((key: string) => [key, undefined] as const)
    : Object.entries(selection)
  return {
    labels: { ...Object.fromEntries(Object.entries(shared ?? {}).map(([key, field]) => [key, field.label])), ...labels },
    entries: Object.fromEntries(entries.map(([key, entry]) => {
      const field = shared?.[key]
      const preset = field && presetFor(field)
      return [key, typeof entry === 'function' || entry && 'cell' in Object(entry) ? entry : { ...preset, ...entry }]
    })),
  }
}
