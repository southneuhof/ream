import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import { z } from 'zod'
import TreeTable from '../TreeTable.vue'
import { frame } from '../../inputs/__tests__/harness'
import { mountCore } from './harness'
import type { TreeRowScope } from '../contracts'
import './browser.css'

type TreeRecord = { id: string; name: string; children: TreeRecord[] }

const data: TreeRecord[] = [{ id: 'root', name: 'Root', children: [{ id: 'branch', name: 'Branch', children: [] }] }]

describe('TreeTable browser keyboard and focus', () => {
  it('toggles disclosures by keyboard and restores focus when collapsing a subtree footer', async () => {
    const rowClick = vi.fn()
    const { host } = mountCore(TreeTable, {
      schema: z.object({ id: z.string(), name: z.string(), children: z.array(z.unknown()) }),
      columns: { name: { label: 'Name' } },
      data, rowKey: 'id', treeColumn: 'name', pagination: false,
      children: (record: TreeRecord) => record.children,
      subtreeFooterRows: ({ record, tree }: TreeRowScope<TreeRecord>) => tree.expanded
        ? [{ key: 'subtotal', cells: { name: { render: () => h('button', { type: 'button', onClick: tree.toggleExpanded }, `Close ${record.name}`) } } }]
        : [],
      'onRow-click': rowClick,
    })
    await frame(1)

    const rootButton = host.querySelector<HTMLButtonElement>('button[aria-label="Expand Root"]')!
    rootButton.focus()
    await userEvent.keyboard('{Enter}')
    await frame(1)
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3)

    const closeRoot = [...host.querySelectorAll<HTMLButtonElement>('tbody button')].find((b) => b.textContent === 'Close Root')!
    closeRoot.focus()
    await userEvent.keyboard('{Enter}')
    await frame(1)
    expect(closeRoot.isConnected).toBe(false)
    expect(document.activeElement).toBe(rootButton)
    expect(rowClick).not.toHaveBeenCalled()
  })
})
