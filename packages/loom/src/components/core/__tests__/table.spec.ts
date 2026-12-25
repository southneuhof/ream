import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import { z as z4 } from 'zod/v4'
import Table from '../Table.vue'
import { createMemoryQueryLocationAdapter } from '../../../runtime'
import { flush, mountCore } from './harness'

const schema = z.object({ name: z.string(), status: z.string() })
const columns = { name: { label: 'Name', sortable: true }, status: { label: 'Status' } }
const rows = [{ name: 'Admin', status: 'open' }, { name: 'Editor', status: 'closed' }]

describe('Table core', () => {
  it('validates querySchema and sortKey and keeps supplied queries controlled with a namespace', async () => {
    const load = vi.fn((_ctx: { query: { status: string } }) => ({ data: rows, meta: { totalPage: 2, total: 20 } }))
    const view = mountCore(Table, {
      schema, columns: { name: { label: 'Name' } }, query: { status: 'invalid' },
      querySchema: z.object({ status: z.enum(['active']) }), load,
    })
    await flush(10)
    expect(load).not.toHaveBeenCalled()
    expect(view.find('[role="alert"]')?.textContent).toContain('Collection query does not match querySchema at "status".')
    await view.setProps({ query: { status: 'active', page: 2, pageSize: 10, unsupported: 'drop' } })
    await vi.waitFor(() => expect(view.text()).toContain('Admin'))
    expect(load.mock.calls[0]?.[0].query).toEqual({ status: 'active', page: 2, pageSize: 10 })

    expect(() => mountCore(Table, {
      schema: z4.object({ createdAt: z4.string() }),
      columns: { createdAt: { label: 'Created at', sortable: true, sortKey: 'createdAt' } },
      data: [{ createdAt: '2026-09-25' }], querySchema: z4.object({ sort: z4.enum(['name']) }),
    })).toThrow('Table column "createdAt" member "sortKey" must be a key in the bound query schema.')

    const location = createMemoryQueryLocationAdapter()
    const updates = vi.fn()
    const controlled = mountCore(Table, {
      schema, columns, namespace: 'roles', query: { page: 1, pageSize: 10 },
      load: () => ({ data: rows, meta: { total: 40, pageSize: 10, totalPage: 4 } }), 'onUpdate:query': updates,
    }, { adapters: { query: location } })
    await flush()
    controlled.all('nav button')[1]!.click()
    await flush()
    expect(updates).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
    expect(location.read('roles')).toEqual({})
  })

  it('toggles sort direction, bounds pagination, resets page on page-size change, and isolates row actions', async () => {
    const load = vi.fn(() => ({ data: rows, meta: { total: 20, pageSize: 10, totalPage: 2 } }))
    const onRowClick = vi.fn()
    const view = mountCore(Table, { schema, columns, load, 'onRow-click': onRowClick }, {
      slots: {
        'page-size-control': ({ setPageSize }) => h('button', { onClick: () => (setPageSize as (n: number) => void)(5) }, 'Show 5'),
        'row-actions': ({ record }) => h('button', { class: 'row-action' }, String((record as typeof rows[number]).name)),
      },
    })
    await flush()
    for (const order of ['asc', 'desc']) {
      view.find('th button')!.click()
      await flush()
      expect(load.mock.calls.at(-1)?.[0].query).toMatchObject({ sort: 'name', order, page: 1 })
    }
    const [prev, next, showFive] = view.all('nav button') as HTMLButtonElement[]
    expect(prev.disabled).toBe(true)
    next.click()
    await flush()
    expect(view.exposed().query).toMatchObject({ page: 2 })
    expect((view.all('nav button')[1] as HTMLButtonElement).disabled).toBe(true)
    showFive.click()
    await flush()
    expect(view.exposed().query).toMatchObject({ page: 1, pageSize: 5 })

    view.find<HTMLButtonElement>('.row-action')!.click()
    expect(onRowClick).not.toHaveBeenCalled()
    view.find('tbody tr:first-child td:first-child')!.click()
    expect(onRowClick).toHaveBeenCalledWith(rows[0], 0)
  })

  it('computes dynamic footerRows from records and result context', async () => {
    const view = mountCore(Table, {
      columns: { name: { label: 'Name' }, qty: { label: 'Qty', align: 'end' } },
      load: async () => ({ data: [{ id: 1, name: 'A', qty: 2 }, { id: 2, name: 'B', qty: 3 }], context: { label: 'Total' } }),
      footerRows: ({ records, context }) => [{
        key: 'total',
        cells: {
          name: { text: String((context as { label: string }).label) },
          qty: { text: records.reduce((sum, r) => sum + Number((r as { qty: number }).qty), 0), align: 'end' },
        },
      }],
    })
    await flush(10)
    expect(view.find('tfoot')?.textContent).toContain('Total')
    expect(view.find('tfoot')?.textContent).toContain('5')
  })
})
