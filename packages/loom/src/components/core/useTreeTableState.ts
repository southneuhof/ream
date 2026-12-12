import { computed, shallowRef, toRaw } from 'vue'
import type { TreePresentationOptions } from './contracts'

export function buildTreeTableIndex<TRecord extends object>(
  records: readonly TRecord[],
  rowKey: TreePresentationOptions<TRecord>['rowKey'],
  getChildren: TreePresentationOptions<TRecord>['children'],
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
    if ((typeof value !== 'string' && typeof value !== 'number') || value === '') {
      throw new Error('[loom] TreeTable rowKey must resolve to a nonempty string or a number.')
    }
    const key = String(value)
    if (parentKeys.has(key)) throw new Error(`[loom] TreeTable has a duplicate key "${key}".`)
    const children = getChildren(record)
    entries.set(record, { key, children })
    parentKeys.set(key, parent)
    if (children.length) branchKeys.push(key)
    for (let index = children.length - 1; index >= 0; index--) stack.push({ record: children[index], parent: key })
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

export function useTreeTableState(props: Pick<TreePresentationOptions<object>, 'expandedKeys' | 'defaultExpandedKeys'>, branchKeys: () => readonly string[]) {
  const defaults = props.defaultExpandedKeys ?? []
  const expandAll = defaults === 'all'
  const internal = shallowRef<readonly string[]>(expandAll ? [] : defaults)
  return {
    expandedKeys: computed(() => {
      if (props.expandedKeys !== undefined) return props.expandedKeys
      if (!expandAll) return internal.value
      const collapsed = new Set(internal.value)
      return branchKeys().filter(key => !collapsed.has(key))
    }),
    setExpandedKeys(keys: readonly string[]) {
      const next = new Set(keys)
      if (props.expandedKeys === undefined) {
        internal.value = expandAll ? branchKeys().filter(key => !next.has(key)) : [...next]
      }
      return [...next]
    },
  }
}
