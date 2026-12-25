import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { toast } from 'vue-sonner'
import { z } from 'zod'
import type { DetailViewControls, DetailViewReadyProps } from '../contracts'
import DetailView from '../DetailView.vue'
import Detail from '../../core/Detail.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

const record = { id: 'r1', name: 'Admin' }
type Role = typeof record
const schema = z.object({ id: z.string(), name: z.string() })
const fields = { name: { label: 'Name' } }
const detail = { schema, fields, data: record }

async function confirmDelete(host: HTMLElement) {
  ;[...host.querySelectorAll<HTMLButtonElement>('header button')].find((n) => n.textContent?.trim() === 'Delete')!.click()
  await flush()
  ;[...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((n) => n.textContent?.trim() === 'Delete')!.click()
  await flush()
}

afterEach(() => vi.restoreAllMocks())

describe('DetailView', () => {
  it('renders header, back target, and loads one record for body and controls slots', async () => {
    const backTo = { name: 'test-route' }
    const pending = Promise.withResolvers<Role>()
    const load = vi.fn(() => pending.promise)
    const view = mountCore(DetailView, { title: 'Role', detail: { schema, fields, id: record.id, load }, backTo }, {
      uiDefaults: { backLabel: 'Back to list' },
      slots: {
        loading: () => h('p', 'Loading role'),
        'header-actions': ({ loading, record: r }: DetailViewControls<Role>) => h('button', { disabled: loading }, `Edit ${r?.name}`),
        body: ({ record: r, detail: ready }: DetailViewReadyProps<Role>) => { expect(ready).not.toHaveProperty('load'); return h('section', [h(Detail, { ...ready }), h('aside', r.name)]) },
      },
    })
    await flush()
    expect(view.find('a[aria-label="Back to list"]')?.getAttribute('href')).toBe(view.router.resolve(backTo).href)
    expect(view.find<HTMLButtonElement>('header button')!.disabled).toBe(true)
    pending.resolve(record)
    await flush()
    expect(load).toHaveBeenCalledOnce()
    expect(view.find('aside')?.textContent).toBe('Admin')
    await view.setProps({ backTo: false })
    expect(view.find('[aria-label="Back to list"]')).toBeNull()
  })

  it('orders actions by permission, deletes via route or history, and isolates navigation and stale delete errors', async () => {
    const deleteRecord = vi.fn(async () => undefined)
    const view = mountCore(DetailView, {
      detail, title: 'Fallback', backTo: '/roles', deleteRecord,
      updateRoute: ({ id }: Role) => ({ name: 'test-route', query: { edit: id } }), recordIdentity: ({ id }: Role) => id, can: () => true,
    }, { slots: { title: ({ record: r }: DetailViewControls<Role>) => r?.name, 'header-actions': () => h('button', 'Complete') } })
    await flush()
    const labels = () => view.all('header a:not([aria-label="Back"]), header button').map((n) => n.textContent?.trim())
    expect(labels()).toEqual(['Edit', 'Delete', 'Complete'])
    await view.setProps({ can: (op: string) => op === 'update' })
    expect(labels()).toEqual(['Edit', 'Complete'])
    await view.setProps({ can: () => true })
    await confirmDelete(view.host)
    expect(deleteRecord).toHaveBeenCalledWith(record)
    await vi.waitFor(() => expect(view.router.currentRoute.value.path).toBe('/roles'))
    view.unmount()

    const historyView = mountCore(DetailView, { detail: { ...detail, id: record.id }, backTo: 'history', deleteRecord: async () => undefined, can: () => true })
    const back = vi.spyOn(historyView.router, 'back').mockImplementation(() => undefined)
    await flush()
    await confirmDelete(historyView.host)
    expect(back).toHaveBeenCalledOnce()
    historyView.unmount()

    const normalizeError = vi.fn(() => ({ message: 'Write failed' }))
    const failure = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const navFail = mountCore(DetailView, { detail, afterDeleteTo: '/overview', deleteRecord: async () => undefined }, { adapters: { data: { normalizeError } } })
    await navFail.router.isReady()
    navFail.router.beforeEach((t) => { if (t.path === '/overview') throw new Error('Nav error') })
    navFail.router.onError(() => undefined)
    await confirmDelete(navFail.host)
    await vi.waitFor(() => expect(failure).toHaveBeenCalledExactlyOnceWith('Nav error'))
    expect(normalizeError).not.toHaveBeenCalled()
    navFail.unmount()

    const pending = Promise.withResolvers<{ removed: string }>()
    let deletion: Promise<unknown> | undefined
    const stale = mountCore(DetailView, { detail: { ...detail, id: record.id }, afterDeleteTo: '/overview', deleteRecord: () => pending.promise }, {
      slots: { 'header-actions': ({ record: r, deleteRecord: run }: DetailViewControls<Role>) => h('button', { class: 'slot-delete', onClick: () => { if (r) deletion = run?.(r) } }, 'Delete') },
    })
    await stale.router.isReady()
    const replace = vi.spyOn(stale.router, 'replace')
    await flush()
    stale.find('.slot-delete')!.click()
    await stale.setProps({ detail: { ...detail, id: 'second', data: { id: 'second', name: 'Second' } } })
    pending.resolve({ removed: record.id })
    await expect(deletion).resolves.toEqual({ removed: record.id })
    expect(replace).not.toHaveBeenCalled()
  })
})
