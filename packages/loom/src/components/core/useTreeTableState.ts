import { computed, nextTick, shallowRef, toRaw, watch } from 'vue'
import type { TreePresentationOptions } from './contracts'

function buildTreeTableIndex<TRecord extends object>(
  records: readonly TRecord[], rowKey: TreePresentationOptions<TRecord>['rowKey'], getChildren: TreePresentationOptions<TRecord>['children'],
) {
  const entries = new Map<TRecord, { key: string; children: readonly TRecord[] }>()
  const parentKeys = new Map<string, string | null>()
  const branchKeys: string[] = []
  const stack = [...records].reverse().map(record => ({ record, parent: null as string | null }))
  while (stack.length) {
    const { record: input, parent } = stack.pop()!
    const record = toRaw(input)
    if (entries.has(record)) throw new Error('[loom] TreeTable children contain a cycle or a repeated record reference.')
    const value = typeof rowKey === 'function' ? rowKey(record) : Reflect.get(record, rowKey)
    if ((typeof value !== 'string' && typeof value !== 'number') || value === '') throw new Error('[loom] TreeTable rowKey must resolve to a nonempty string or a number.')
    const key = String(value)
    if (parentKeys.has(key)) throw new Error(`[loom] TreeTable has a duplicate key "${key}".`)
    const rawChildren = typeof getChildren === 'function' ? getChildren(record) : Reflect.get(record, getChildren ?? 'children')
    const children = Array.isArray(rawChildren) ? rawChildren as readonly TRecord[] : []
    entries.set(record, { key, children }); parentKeys.set(key, parent)
    if (children.length) branchKeys.push(key)
    for (let i = children.length - 1; i >= 0; i--) stack.push({ record: children[i], parent: key })
  }
  return {
    branchKeys, parentKeys,
    childrenFor: (record: TRecord) => entries.get(toRaw(record))!.children,
    keyFor: (record: TRecord) => entries.get(toRaw(record))!.key,
    ancestorsFor(key: string) {
      const ancestors: string[] = []
      for (let parent = parentKeys.get(key); parent != null; parent = parentKeys.get(parent)) ancestors.push(parent)
      return ancestors.reverse()
    },
  }
}

export function useTreeTableState<TRecord extends object>(
  props: { records: readonly TRecord[]; tree?: TreePresentationOptions<TRecord> },
  publish: (keys: string[]) => void,
) {
  const index = computed(() => props.tree && buildTreeTableIndex(props.records, props.tree.rowKey, props.tree.children))
  const defaults = props.tree?.defaultExpandedKeys ?? []
  const expandAll = defaults === 'all'
  const internal = shallowRef<readonly string[]>(expandAll ? [] : defaults)
  const branches = () => index.value?.branchKeys ?? []
  const expandedKeys = computed(() => {
    if (props.tree?.expandedKeys !== undefined) return props.tree.expandedKeys
    if (!expandAll) return internal.value
    const collapsed = new Set(internal.value)
    return branches().filter(k => !collapsed.has(k))
  })
  const hierarchy = computed(() => index.value && props.tree && { ...index.value, treeColumn: props.tree.treeColumn, expandedKeys: expandedKeys.value })
  const rows = new WeakMap<HTMLTableRowElement, { key: string; footer: boolean }>()

  watch(() => hierarchy.value?.expandedKeys, (keys, previous) => {
    const state = hierarchy.value
    if (!state || !keys || !previous || typeof document === 'undefined') return
    const active = document.activeElement
    let row = active?.closest('tr')
    while (row && !rows.has(row)) row = row.parentElement?.closest('tr')
    const focused = row && rows.get(row)
    if (!focused) return
    const expanded = new Set(keys)
    let target: string | undefined
    for (let key = focused.footer ? focused.key : state.parentKeys.get(focused.key); key != null; key = state.parentKeys.get(key)) {
      if (!expanded.has(key)) target = previous.includes(key) ? key : undefined
    }
    if (target === undefined) return
    const root = row?.closest('table')
    void nextTick(() => {
      if (!active?.isConnected) Array.from(root?.querySelectorAll<HTMLButtonElement>('.is-tree-table-disclosure') ?? [])
        .find(b => b.closest('table') === root && b.closest('tr')?.dataset.treeKey === target)?.focus()
    })
  })

  function updateExpandedKeys(keys: readonly string[]) {
    if (!props.tree) return
    const next = new Set(keys)
    if (props.tree.expandedKeys === undefined) internal.value = expandAll ? branches().filter(k => !next.has(k)) : [...next]
    publish([...next])
  }
  return {
    hierarchy, updateExpandedKeys,
    registerRow: (el: unknown, key: string, footer = false) => { if (el instanceof HTMLTableRowElement) rows.set(el, { key, footer }) },
    commands: {
      expandAll: () => updateExpandedKeys([...expandedKeys.value, ...branches()]),
      collapseAll: () => updateExpandedKeys([]),
      reveal: (keys: readonly string[]) => updateExpandedKeys([...expandedKeys.value, ...keys.flatMap(k => index.value?.ancestorsFor(k) ?? [])]),
    },
  }
}
