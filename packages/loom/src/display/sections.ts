export function groupSections<T>(
  entries: readonly T[], keyOf: (entry: T) => string,
  sections?: readonly { title: string; description?: string; fields: readonly string[] }[],
) {
  const groups: { key: string; title?: string; description?: string; entries: readonly T[] }[] = []
  if (!sections?.length) return groups.concat({ key: 'default', entries })

  const remaining = new Map(entries.map((entry) => [keyOf(entry), entry]))
  for (const [index, section] of sections.entries()) {
    const members = section.fields.flatMap((key) => {
      const entry = remaining.get(key)
      remaining.delete(key)
      return entry === undefined ? [] : [entry]
    })
    if (members.length) groups.push({ key: `section-${index}`, title: section.title, description: section.description, entries: members })
  }
  if (remaining.size) groups.push({ key: 'section-remaining', entries: [...remaining.values()] })
  return groups
}
