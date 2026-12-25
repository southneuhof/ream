import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { useLoader } from '../loader'
import { collectionKey, createFrameworkQueryClient, createPageReadiness, invalidateResourceData, recordKey, resourceOptionsKey } from '../client'
import type { CollectionLoadContext } from '../../contracts'
import { flush } from '../../components/core/__tests__/harness'
import { withApp } from './harness'

afterEach(() => vi.restoreAllMocks())

const context = { query: {}, searchParameters: {} }
const resource = 'roles'
const key = collectionKey({ resource })
const errors = () => vi.spyOn(toast, 'error').mockImplementation(() => '')

describe('loader', () => {
  it('shares cached reads by key and tracks page readiness through refresh errors', async () => {
    const page = document.createElement('main')
    const readiness = createPageReadiness(page)
    const pending = Promise.withResolvers<string>()
    const load = vi.fn(() => pending.promise).mockResolvedValueOnce('Admin')
    readiness.begin()
    const { result, app } = withApp(() => [useLoader({ key, context, load }), useLoader({ key, context, load })], { readiness })
    readiness.settle()
    await vi.waitFor(() => expect(page.dataset.pageState).toBe('ready'))
    expect(result.map((r) => r.data.value)).toEqual(['Admin', 'Admin'])
    expect(load).toHaveBeenCalledOnce()
    readiness.begin(); readiness.settle()
    const refresh = expect(result[0]!.refresh()).rejects.toThrow('Failed')
    pending.reject(new Error('Failed'))
    await refresh
    await vi.waitFor(() => expect(page.dataset).toMatchObject({ pageState: 'error', pageError: 'Failed' }))
    app.unmount()
  })

  it.each(['page', 'unmount', 'disable'])('silences obsolete reads on %s change', async (change) => {
    const error = errors()
    const page = ref(1)
    const enabled = ref(true)
    const pending = Promise.withResolvers<string>()
    const load = vi.fn(({ signal }: CollectionLoadContext) => (page.value === 1 ? pending.promise : 'Current'))
    const { result, app } = withApp(() => useLoader({ key: () => collectionKey({ resource, query: { page: page.value } }), enabled, context, load }))
    await flush()
    const signal = load.mock.calls[0][0].signal!
    if (change === 'unmount') app.unmount()
    else if (change === 'disable') enabled.value = false
    else page.value = 2
    await flush()
    pending.reject(new Error('Abandoned'))
    await flush()
    if (change !== 'disable') expect(signal.aborted).toBe(true)
    if (page.value === 2) expect(result.data.value).toBe('Current')
    expect(error).not.toHaveBeenCalled()
    if (change !== 'unmount') app.unmount()
  })

  it('normalizes and reports each terminal error once after retries and on enable', async () => {
    const error = errors()
    const load = vi.fn(async () => { throw new Error('Refused') })
    const queryClient = createFrameworkQueryClient()
    queryClient.setDefaultOptions({ queries: { retry: 1, retryDelay: 0, retryOnMount: false } })
    const adapters = { data: { normalizeError: (e: unknown) => ({ message: 'normalized: ' + String(e) }) } }
    const expected = 'normalized: Error: Refused'
    const first = withApp(() => [useLoader({ key, context, load }), useLoader({ key, context, load })], { queryClient, adapters })
    await vi.waitFor(() => expect(first.result.map((r) => r.error.value?.message)).toEqual([expected, expected]))
    expect(error).toHaveBeenCalledExactlyOnceWith(expected)
    first.app.unmount()

    const enabled = ref(false)
    const deferred = withApp(() => useLoader({ key: collectionKey({ resource: 'deferred' }), context, enabled, load }), { adapters })
    await flush()
    enabled.value = true
    await vi.waitFor(() => expect(deferred.result.error.value?.message).toBe(expected))
    expect(error).toHaveBeenCalledTimes(2)
    deferred.app.unmount()
  })

  it('handles static data, scoped invalidation, and canceled refresh siblings', async () => {
    const staticView = withApp(() => useLoader({ key, context, data: 'Static', load: undefined }))
    expect(staticView.result.data.value).toBe('Static')
    staticView.app.unmount()
    expect(() => withApp(() => useLoader({ key, context, data: 'Static', load: () => 'Other' }))).toThrow('data` and `load')

    const queryClient = createFrameworkQueryClient({ staleTime: Infinity, retry: 0 })
    const scope = { resource, searchParameters: { tenant: 'north' } }
    let version = 1
    const keys = [collectionKey({ ...scope, query: { page: 2 } }), resourceOptionsKey({ ...scope, operation: 'picker' }), recordKey({ ...scope, id: 'admin', variant: 'display' }), recordKey({ ...scope, id: 'editor', variant: 'display' }), collectionKey({ resource: 'users' })]
    const scoped = withApp(() => keys.map((k) => useLoader({ key: k, context, load: () => version })), { queryClient })
    const values = () => scoped.result.map((r) => r.data.value)
    await vi.waitFor(() => expect(values()).toEqual([1, 1, 1, 1, 1]))
    version++
    await invalidateResourceData(queryClient, { resource, id: 'admin' })
    expect(values()).toEqual([2, 2, 2, 1, 1])
    scoped.app.unmount()

    const error = errors()
    const pending = Promise.withResolvers<string>()
    const first = vi.fn(({ signal }: CollectionLoadContext) => pending.promise).mockResolvedValueOnce('First')
    const sibling = vi.fn(() => pending.promise).mockResolvedValueOnce('Other')
    const pair = withApp(() => [useLoader({ key, context, load: first }), useLoader({ key: recordKey({ resource, id: 1, variant: 'display' }), context, load: sibling })], { queryClient })
    await vi.waitFor(() => expect(pair.result.map((r) => r.data.value)).toEqual(['First', 'Other']))
    const refresh = expect(invalidateResourceData(queryClient, { resource })).rejects.toThrow('Sibling failed')
    await vi.waitFor(() => expect(sibling).toHaveBeenCalledTimes(2))
    await queryClient.cancelQueries({ queryKey: key, exact: true })
    expect(first.mock.calls[1][0].signal?.aborted).toBe(true)
    pending.reject(new Error('Sibling failed'))
    await refresh
    expect(error).toHaveBeenCalledExactlyOnceWith('Sibling failed')
    pair.app.unmount()
  })
})
