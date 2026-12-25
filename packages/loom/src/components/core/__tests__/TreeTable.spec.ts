import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import TreeTable from '../TreeTable.vue'
import type { TreeRowScope } from '../contracts'
import { flush, mountCore } from './harness'

type TreeRecord = { id: string; name: string; status: string; children: TreeRecord[] }

const columns = { name: { label: 'Name' }, status: { label: 'Status' } }
const schema = z.object({ id: z.string(), name: z.string(), status: z.string(), children: z.array(z.unknown()) })
const makeTree = () => {
  const grandchild: TreeRecord = { id: 'grandchild', name: 'Grandchild', status: 'deep', children: [] }
  const childA: TreeRecord = { id: 'child-a', name: 'Child A', status: 'open', children: [grandchild] }
  const childB: TreeRecord = { id: 'child-b', name: 'Child B', status: 'closed', children: [] }
  const rootA: TreeRecord = { id: 'root-a', name: 'Root A', status: 'open', children: [childA, childB] }
  const rootB: TreeRecord = { id: 'root-b', name: 'Root B', status: 'open', children: [] }
  return { roots: [rootA, rootB], rootA, grandchild, rootB }
}
const treeProps = (overrides: Record<string, unknown> = {}) => ({
  schema, columns, rowKey: 'id', treeColumn: 'name', pagination: false,
  children: (record: TreeRecord) => record.children, ...overrides,
})
const visibleNames = (view: ReturnType<typeof mountCore>) =>
  view.all('tbody tr .is-tree-table-label').map((el) => el.textContent?.trim())

describe('TreeTable', () => {
  it('places nested subtree footer rows after each expanded subtree with matching tree indentation', async () => {
    const view = mountCore(TreeTable, treeProps({
      data: makeTree().roots, defaultExpandedKeys: ['root-a', 'child-a'],
      subtreeFooterRows: ({ record, tree }: TreeRowScope<TreeRecord>) =>
        tree.expanded ? [{ key: 'total', cells: { name: { text: `${record.name} subtotal` }, status: { text: `Total ${record.name}` } } }] : [],
    }))
    await flush()
    const rows = view.all('tbody tr')
    expect(rows.map((r) => r.getAttribute('data-tree-key') ?? r.textContent)).toEqual([
      'root-a', 'child-a', 'grandchild', 'Child A subtotalTotal Child A', 'child-b', 'Root A subtotalTotal Root A', 'root-b',
    ])
    expect(rows[3]!.className).toContain('font-medium')
    expect(rows[3]!.querySelector<HTMLElement>('td > div')?.style.paddingInlineStart).toContain('* 1 + 2.5rem')
    expect(rows[5]!.querySelector<HTMLElement>('td > div')?.style.paddingInlineStart).toContain('* 0 + 2.5rem')
  })

  it('expands multi-depth rows in sibling order, supplies original records to slots, and ignores action clicks', async () => {
    const tree = makeTree()
    const rowClick = vi.fn()
    const cell = vi.fn(({ value }) => h('strong', `custom:${value}`))
    const view = mountCore(TreeTable, treeProps({ data: tree.roots, 'onRow-click': rowClick }), {
      slots: { 'cell:name': cell, 'row-actions': ({ record }) => h('button', { class: 'row-action', type: 'button' }, (record as TreeRecord).name) },
    })
    await flush()
    expect(visibleNames(view)).toEqual(['custom:Root A', 'custom:Root B'])
    view.find<HTMLButtonElement>('button[aria-label="Expand Root A"]')!.click()
    await flush()
    view.find<HTMLButtonElement>('button[aria-label="Expand Child A"]')!.click()
    await flush()
    expect(visibleNames(view)).toEqual(['custom:Root A', 'custom:Child A', 'custom:Grandchild', 'custom:Child B', 'custom:Root B'])
    expect(cell.mock.calls.find(([s]) => s.record.id === 'grandchild')?.[0].record).toBe(tree.grandchild)

    view.find<HTMLButtonElement>('.row-action')!.click()
    expect(rowClick).not.toHaveBeenCalled()
    view.find('tbody tr:last-child')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(rowClick).toHaveBeenCalledWith(tree.rootB, 4)
  })

  it('supports controlled expandedKeys, server paging summary, server sort, and querySchema validation', async () => {
    const tree = makeTree()
    const supplied = ['root-a']
    const updates = vi.fn()
    const controlled = mountCore(TreeTable, treeProps({ data: tree.roots, expandedKeys: supplied, 'onUpdate:expandedKeys': updates }))
    await flush()
    controlled.find<HTMLButtonElement>('button[aria-label="Collapse Root A"]')!.click()
    await flush()
    expect(updates).toHaveBeenCalledWith([])
    expect(supplied).toEqual(['root-a'])
    await controlled.setProps({ expandedKeys: [] })
    expect(controlled.all('tbody tr')).toHaveLength(2)

    const paged = mountCore(TreeTable, treeProps({ data: [tree.rootA], pagination: 'always', meta: { total: 3, pageSize: 1, totalPage: 3 }, defaultExpandedKeys: ['root-a'] }))
    await flush()
    expect(paged.text()).toContain('Showing data 1–1 out of 3')

    const updateQuery = vi.fn()
    const sorted = mountCore(TreeTable, treeProps({
      columns: { name: { label: 'Name', sortable: true } },
      load: async () => ({ data: [{ id: 'z', name: 'Zebra', status: '', children: [] }, { id: 'a', name: 'Alpha', status: '', children: [] }] }),
      querySchema: z.object({ page: z.number(), pageSize: z.number(), search: z.string().optional(), sort: z.string().optional(), order: z.string().optional() }),
      'onUpdate:query': updateQuery,
    }), { slots: { error: ({ error }) => h('p', String((error as Error).message)) } })
    await flush(10)
    sorted.all('thead th button')[0]!.click()
    await flush(10)
    expect(updateQuery).toHaveBeenCalledWith(expect.objectContaining({ sort: 'name', order: 'asc' }))
    expect(visibleNames(sorted)).toEqual(['Zebra', 'Alpha'])
    sorted.exposed().updateQuery({ search: 42 })
    await flush(10)
    expect(sorted.text()).toContain('Collection query does not match querySchema at "search"')
  })

  it('defaults children to the children property and accepts a property name', async () => {
    const view = mountCore(TreeTable, {
      columns: { name: { label: 'Name' } },
      data: [{ id: 'root-a', name: 'Root A', children: [{ id: 'a1', name: 'Child A1', children: [] }, { id: 'a2', name: 'Child A2', children: [] }] }],
      rowKey: 'id',
      treeColumn: 'name',
      defaultExpandedKeys: ['root-a'],
    })
    await flush()
    expect(visibleNames(view)).toEqual(['Root A', 'Child A1', 'Child A2'])

    const keyed = mountCore(TreeTable, {
      columns: { name: { label: 'Name' } },
      data: [{ id: 'p', name: 'Parent', items: [{ id: 'c', name: 'Child', items: [] }] }],
      rowKey: 'id',
      children: 'items',
      treeColumn: 'name',
      defaultExpandedKeys: ['p'],
    })
    await flush()
    expect(visibleNames(keyed)).toEqual(['Parent', 'Child'])
  })
})
