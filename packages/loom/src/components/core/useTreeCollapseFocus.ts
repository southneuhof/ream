import { nextTick, watch } from 'vue'

export function useTreeCollapseFocus(getHierarchy: () => {
  expandedKeys: readonly string[]
  parentKeys: ReadonlyMap<string, string | null>
} | undefined) {
  const rows = new WeakMap<HTMLTableRowElement, { key: string; footer: boolean }>()
  watch(() => getHierarchy()?.expandedKeys, (keys, previous) => {
    const hierarchy = getHierarchy()
    if (!hierarchy || !keys || !previous || typeof document === 'undefined') return
    const active = document.activeElement
    let row = active?.closest('tr')
    while (row && !rows.has(row)) row = row.parentElement?.closest('tr')
    const focused = row && rows.get(row)
    if (!focused) return

    const expanded = new Set(keys)
    let target: string | undefined
    for (let key = focused.footer ? focused.key : hierarchy.parentKeys.get(focused.key); key != null; key = hierarchy.parentKeys.get(key)) {
      if (!expanded.has(key)) target = previous.includes(key) ? key : undefined
    }
    if (target === undefined) return
    const root = row?.closest('table')
    void nextTick(() => {
      if (active?.isConnected) return
      const button = Array.from(root?.querySelectorAll<HTMLButtonElement>('.is-tree-table-disclosure') ?? [])
        .find(button => button.closest('table') === root && button.closest('tr')?.dataset.treeKey === target)
      button?.focus()
    })
  })
  return (element: unknown, key: string, footer = false) => {
    if (element instanceof HTMLTableRowElement) rows.set(element, { key, footer })
  }
}
