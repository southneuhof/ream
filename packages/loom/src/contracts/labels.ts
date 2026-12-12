export type Label = string | (() => string)

export type LabelDictionary = Readonly<Record<string, Label | undefined>>

export function resolveLabel(key: string, override?: Label | null, labels?: LabelDictionary): string {
  const dictionaryLabel = labels && Object.hasOwn(labels, key) ? labels[key] : undefined
  const label = override ?? dictionaryLabel ?? key
  return typeof label === 'function' ? label() : label
}
