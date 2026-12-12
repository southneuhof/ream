import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import Table from '../Table.vue'
import { deferred, flush, mountCore } from './harness'
import { collectExportRows } from '../../../exports/collectRows'
import type { CollectionResult } from '../../../contracts'
import type { CollectionSlotProps } from '../contracts'

const schema = z.object({ id: z.number(), name: z.string() })
const columns = { name: { label: 'Name' } }

describe('Table collection slot', () => {
  it('keeps the loading state in TableContent until the custom slot is ready', async () => {
    const pending = vi.fn(() => deferred<CollectionResult<{ id: string; name: string }>>().promise)
    const collection = vi.fn(({ records }: { records: { id: string; name: string }[] }) => h('p', { class: 'slot-view' }, records.map((record) => record.name).join(',')))
    const view = mountCore(
      Table,
      { schema, columns, load: pending },
      { slots: { collection } },
    )

    expect(view.find('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Loading…')
    expect(collection).not.toHaveBeenCalled()
    view.unmount()
  })

  it('keeps the error state in TableContent when a custom slot exists', async () => {
    const collection = vi.fn(() => h('p', { class: 'slot-view' }, 'Custom'))
    const view = mountCore(
      Table,
      { schema, columns, load: async () => { throw new Error('Broken') } },
      { slots: { collection } },
    )
    await flush()

    expect(view.find('[role="alert"]')?.textContent).toContain('Broken')
    expect(collection).not.toHaveBeenCalled()
    view.unmount()
  })

  it('keeps the empty state in TableContent when a custom slot exists', async () => {
    const collection = vi.fn(() => h('p', { class: 'slot-view' }, 'Custom'))
    const view = mountCore(
      Table,
      { schema, columns, load: async () => ({ data: [] }) },
      { slots: { collection } },
    )
    await flush()

    expect(view.text()).toContain('No data')
    expect(collection).not.toHaveBeenCalled()
    view.unmount()
  })

  it('serves the loaded collection through the slot without rendering the table', async () => {
    const load = vi.fn(async (): Promise<CollectionResult<{ id: string; name: string }>> => ({
      data: [{ id: '1', name: 'One' }],
      meta: { page: 1, pageSize: 10, total: 1, totalPage: 1 },
    }))
    const view = mountCore(
      Table,
      { schema, columns, load },
      {
        slots: {
          collection: ({ records }: { records: { name: string }[] }) =>
            h('p', { class: 'slot-view' }, records.map((record) => record.name).join(',')),
        },
      },
    )
    await flush()
    expect(view.text()).toContain('One')
    expect(load).toHaveBeenCalledOnce()
    view.unmount()
  })

  it('keeps current rows and passes the failed refresh state to a collection slot', async () => {
    let fail = false
    let collectionState: CollectionSlotProps<{ id: number; name: string }> | undefined
    const load = async (): Promise<CollectionResult<{ id: number; name: string }>> => {
      if (fail) throw new Error('The refresh failed.')
      return { data: [{ id: 1, name: 'Current row' }] }
    }
    const view = mountCore(
      Table,
      { schema, columns, resource: 'stale-table', load },
      {
        slots: {
          collection: (state: CollectionSlotProps<{ id: number; name: string }>) => {
            collectionState = state
            return h('p', { class: 'slot-view' }, state.records.map((record) => record.name).join(','))
          },
        },
      },
    )

    await vi.waitFor(() => expect(view.text()).toContain('Current row'))
    fail = true
    const refresh = view.exposed().refresh
    if (typeof refresh !== 'function') throw new Error('Table did not expose refresh().')
    await expect(refresh()).rejects.toThrow('The refresh failed.')
    await vi.waitFor(() => expect(collectionState?.error?.message).toBe('The refresh failed.'))

    expect(collectionState?.records).toEqual([{ id: 1, name: 'Current row' }])
    expect(collectionState?.loading).toBe(false)
    expect(view.find('[role="alert"]')?.textContent).toContain('The refresh failed.')
    expect(view.text()).toContain('Current row')
    view.unmount()
  })

  it('does not show rows from the prior query while the next query is loading', async () => {
    const nextPage = deferred<CollectionResult<{ id: number; name: string }>>()
    const load = vi.fn(({ query }: { query: Record<string, unknown> }) => Number(query.page) === 1
      ? Promise.resolve({ data: [{ id: 1, name: 'Page one' }], meta: { total: 20, totalPage: 2 } })
      : nextPage.promise)
    const view = mountCore(Table, { schema, columns, load })
    await vi.waitFor(() => expect(view.text()).toContain('Page one'))

    view.find<HTMLButtonElement>('button[aria-label="Next page"]')?.click()
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))

    expect(view.text()).not.toContain('Page one')
    expect(view.find('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Loading…')
    nextPage.resolve({ data: [{ id: 2, name: 'Page two' }], meta: { total: 20, totalPage: 2 } })
    await vi.waitFor(() => expect(view.text()).toContain('Page two'))
    expect(view.text()).not.toContain('Page one')
    view.unmount()
  })
})

describe('export collection paging', () => {
  it('exports 1,000 rows in five requests even when the table page size is ten', async () => {
    const records = Array.from({ length: 1_000 }, (_, id) => ({ id }))
    const requests: { page: number; pageSize: number }[] = []
    const load = async ({ query }: { query: { page: number; pageSize: number } }): Promise<CollectionResult<{ id: number }>> => {
      const { page, pageSize } = query
      requests.push({ page, pageSize })
      return {
        data: records.slice((page - 1) * pageSize, page * pageSize),
        meta: { page, pageSize, total: records.length },
      }
    }
    await expect(collectExportRows({ query: { page: 2, pageSize: 10 }, load })).resolves.toEqual(records)
    expect(requests).toEqual([1, 2, 3, 4, 5].map(page => ({ page, pageSize: 200 })))
  })

  it('rejects a reordered page of the same bigint record identities', async () => {
    const load = async ({ query }: { query: Record<string, unknown> }) => ({
      data: query.page === 1 ? [{ id: 1n }, { id: 2n }] : [{ id: 2n }, { id: 1n }],
      meta: { totalPage: 3 },
    })
    await expect(
      collectExportRows({
        query: {},
        searchParameters: {},
        identityKey: 'id',
        load,
      }),
    ).rejects.toThrowError(/repeated a page/)
  })

  it('rejects repeated ID-less page content including bigint values', async () => {
    await expect(collectExportRows({
      query: {},
      pageSize: 2,
      load: ({ query }: { query: { page?: number } }) => ({
        data: query.page === 1
          ? [{ name: 'One', amount: 1n }, { name: 'Two', amount: 2n }]
          : [{ amount: 2n, name: 'Two' }, { amount: 1n, name: 'One' }],
        meta: { totalPage: 2 },
      }),
    })).rejects.toThrow('Export loader repeated a page.')
  })

  it('exports distinct rows that share an undeclared id', async () => {
    const rows = [{ id: 1, amount: 1n }, { id: 1, amount: '1' }]
    await expect(collectExportRows({
      query: {},
      pageSize: 1,
      load: ({ query }: { query: { page?: number } }) => ({
        data: [query.page === 1 ? rows[0]! : rows[1]!],
        meta: { totalPage: 2 },
      }),
    })).resolves.toEqual(rows)
  })
})
