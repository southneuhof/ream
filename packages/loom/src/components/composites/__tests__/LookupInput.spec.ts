import { describe, expect, it, vi } from 'vitest'
import type { CollectionLoadContext, CollectionResult } from '../../../contracts'
import { createFrameworkQueryClient } from '../../../query/client'
import { defineResource } from '../../../resources/define'
import { useResource } from '../../../resources/useResource'
import { mountLookup, options, type Option } from './lookupHarness'

const row = (view: ReturnType<typeof mountLookup>, index = 0) =>
  view.dialog()?.querySelectorAll<HTMLTableRowElement>('tbody tr')[index]!

describe('LookupInput', () => {
  it('shares resource reads, isolates scopes, and refreshes through the resource owner', async () => {
    let name = 'Before'
    const load = vi.fn(async () => ({ data: [{ id: 'one', name }] }))
    const resource = defineResource({ key: 'lookup-sharing', identity: (r: Option) => r.id })
    const source = { key: resource.key, operation: 'dataset', load }
    const queryClient = createFrameworkQueryClient({ retry: 0, staleTime: Infinity })
    const first = mountLookup({ open: true, source, queryClient })
    const second = mountLookup({ open: true, source, queryClient })
    const scoped = mountLookup({ open: true, source, searchParameters: { tenant: 'isolated' }, queryClient })

    await vi.waitFor(() => {
      expect(row(first)?.textContent).toContain('Before')
      expect(row(second)?.textContent).toContain('Before')
      expect(row(scoped)?.textContent).toContain('Before')
    })
    expect(load).toHaveBeenCalledTimes(2)
    name = 'After'
    await first.app.runWithContext(() => useResource(resource)).invalidate()
    await vi.waitFor(() => expect(row(first)?.textContent).toContain('After'))
    expect(load).toHaveBeenCalledTimes(4)
  })

  it('hydrates scalar IDs, commits dialog selection, and aborts or clears stale searchParameters', async () => {
    const initial = Promise.withResolvers<Option>()
    const load = vi.fn(async () => ({ data: options, meta: { total: 2, page: 1, pageSize: 5 } }))
    const loadDetail = vi.fn(({ id }) => (id === 'one' ? initial.promise : Promise.resolve(options[1])))
    const view = mountLookup({ model: 'one', load, loadDetail, searchParameters: { parentId: 'p1' } })
    expect(view.display()).toBe('1 Selected')
    initial.resolve(options[0]!)
    await vi.waitFor(() => expect(view.display()).toBe('Option one'))
    expect(load).not.toHaveBeenCalled()

    view.open()
    await vi.waitFor(() => expect(row(view, 1)?.textContent).toContain('Option two'))
    row(view, 1).click()
    await view.flush()
    view.save().click()
    await view.flush()
    expect(view.model.value).toBe('two')
    view.cleanup()

    const first = Promise.withResolvers<CollectionResult<Option>>()
    let firstSignal: AbortSignal | undefined
    const abortLoad = vi.fn(({ searchParameters, signal }: CollectionLoadContext) => {
      if (searchParameters?.parentId === 'first') { firstSignal = signal; return first.promise }
      return Promise.resolve({ data: [options[1]], meta: { total: 1, page: 1, pageSize: 5 } })
    })
    const scoped = mountLookup({
      model: 'one', open: true, load: abortLoad,
      loadDetail: async ({ searchParameters }) => (searchParameters?.parentId === 'second' ? undefined : options[0]),
      searchParameters: { parentId: 'first' },
    })
    await scoped.flush()
    scoped.setProps({ searchParameters: { parentId: 'second' } })
    await scoped.flush()
    first.resolve({ data: [options[0]], meta: { total: 1, page: 1, pageSize: 5 } })
    await scoped.flush()
    expect(firstSignal?.aborted).toBe(true)
    expect(row(scoped)?.textContent).toContain('Option two')
    expect(scoped.model.value).toBeNull()
  })

  it('supports multi-record selection, disabled state, and empty placeholders without unnecessary hydration', async () => {
    const loadDetail = vi.fn(async () => options[0])
    const multi = mountLookup({ open: true, multi: true, loadDetail })
    await multi.flush()
    row(multi, 0).click()
    multi.save().click()
    await multi.flush()
    expect(multi.model.value).toEqual([options[0]])
    expect(loadDetail).not.toHaveBeenCalled()

    const disabled = mountLookup({ disabled: true, multi: true, model: [options[0]] })
    await disabled.flush()
    disabled.open()
    await disabled.flush()
    expect(disabled.dialog()).toBeNull()

    const empty = mountLookup({ model: null, placeholder: 'Choose option', loadDetail })
    await empty.flush()
    expect(empty.display()).toBe('Choose option')
    expect(loadDetail).not.toHaveBeenCalled()
  })
})
