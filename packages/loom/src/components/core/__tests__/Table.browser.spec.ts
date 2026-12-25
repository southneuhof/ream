import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { h } from 'vue'
import { z } from 'zod'
import Table from '../Table.vue'
import { frame } from '../../inputs/__tests__/harness'
import { mountCore } from './harness'
import './browser.css'

declare module 'vitest/browser' {
  interface BrowserCommands {
    pointerAction(action: 'down' | 'move' | 'up' | 'reset', deltaX?: number, steps?: number): Promise<void>
  }
}

const schema = z.object({ name: z.string(), status: z.string() })
const columns = { name: { label: 'Name' }, status: { label: 'Status', align: 'end' as const } }
const namespace = 'browser-table-resize'

afterEach(async () => {
  await commands.pointerAction('reset')
  localStorage.removeItem(`is-framework:${namespace}:table:column-sizes`)
})

describe('Table browser layout', () => {
  it('aligns keyed footer cells with a draggable row and persists pointer column resize across remount', async () => {
    const commits: Record<string, number>[] = []
    const mountTable = () => {
      const view = mountCore(Table, {
        namespace, schema, columns, reorderable: true, rowKey: 'name',
        data: [{ name: 'First', status: 'open' }],
        footerRows: [{ key: 'total', cells: { status: { text: 'One open' }, name: { text: 'Total' } } }],
        'onUpdate:columnSizing': (next: Record<string, number>) => commits.push(next),
      }, {
        slots: { 'row-prefix': () => h('span', 'Select'), 'row-actions': () => h('button', 'Open') },
      })
      view.host.style.width = '700px'
      return view
    }

    const first = mountTable()
    const row = await vi.waitUntil(() => first.host.querySelector<HTMLTableRowElement>('tbody tr'), { timeout: 5000 })
    const footer = first.host.querySelector<HTMLTableRowElement>('tfoot tr')!
    expect(footer.cells[2].getBoundingClientRect().left).toBe(row.cells[2].getBoundingClientRect().left)
    expect(footer.cells[2].style.textAlign).toBe('end')

    const header = () => first.host.querySelector<HTMLElement>('thead th:nth-child(2)')!
    const start = header().getBoundingClientRect().width
    await commands.pointerAction('down')
    await commands.pointerAction('move', 80)
    await frame(1)
    expect(header().getBoundingClientRect().width).toBeGreaterThan(start)
    expect(commits).toHaveLength(0)

    await commands.pointerAction('up', 80)
    await frame(1)
    expect(commits).toHaveLength(1)
    const finalWidth = header().getBoundingClientRect().width
    first.unmount()

    const remounted = mountTable()
    await frame(1)
    expect(remounted.host.querySelector<HTMLElement>('thead th:nth-child(2)')!.getBoundingClientRect().width).toBeCloseTo(finalWidth, 0)
  })
})
