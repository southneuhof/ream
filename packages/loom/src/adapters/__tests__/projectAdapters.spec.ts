import { describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h } from 'vue'
import { useResourceRuntime } from '../resourceRuntime'
import { FrameworkPlugin } from '../plugin'
import { defaultDataAdapter, resolveFrameworkAdapters, useFrameworkAdapters } from '../projectAdapters'
import { useFrameworkQueryClient } from '../../query/client'

function mountWith(options?: Parameters<typeof FrameworkPlugin.install>[1]) {
  let adapters: ReturnType<typeof useFrameworkAdapters> | undefined
  const app = createApp(
    defineComponent({
      setup() {
        adapters = useFrameworkAdapters()
        return () => h('div')
      },
    }),
  )
  app.use(FrameworkPlugin, options)
  app.mount(document.createElement('div'))
  return { app, adapters: adapters! }
}

describe('default data adapter', () => {
  it('normalizes errors and unknown rejections', () => {
    expect(defaultDataAdapter.normalizeError(new Error('boom')).message).toBe('boom')
    expect(defaultDataAdapter.normalizeError({ message: 'refused' }).message).toBe('refused')
    expect(defaultDataAdapter.normalizeError(null).message).toBe('Request failed.')
  })

  it('keeps post-write error details when it normalizes the message', () => {
    const error = Object.assign(new Error('The write may have completed.'), {
      code: 'RESOURCE_RESULT_INVALID',
      operation: 'create',
      retryable: false,
      postWrite: true,
    })

    expect(defaultDataAdapter.normalizeError(error)).toEqual({
      message: 'The write may have completed.',
      code: 'RESOURCE_RESULT_INVALID',
      operation: 'create',
      retryable: false,
      postWrite: true,
    })
  })
})

describe('adapter resolution', () => {
  it('falls back to framework defaults for missing optional adapters', () => {
    const resolved = resolveFrameworkAdapters()

    expect(resolved.data.normalizeError(new Error('boom')).message).toBe('boom')
    expect(resolved.query.read('users')).toEqual({})
  })

  it('merges partial error adapters over the defaults', () => {
    const resolved = resolveFrameworkAdapters({ data: { normalizeError: () => ({ message: 'custom' }) } })

    expect(resolved.data.normalizeError(new Error('boom')).message).toBe('custom')
  })
})

describe('plugin installation', () => {
  it('isolates adapters between apps', () => {
    const first = mountWith({ adapters: { access: { allows: () => true } } })
    const second = mountWith({ adapters: { access: { allows: () => false } } })
    const check = { operation: 'update', permission: 'update-records' }

    expect(first.app.runWithContext(useResourceRuntime).adapters.access.allows(check)).toBe(true)
    expect(second.app.runWithContext(useResourceRuntime).adapters.access.allows(check)).toBe(false)
    expect(useResourceRuntime).toThrow('FrameworkPlugin is not installed')
    first.app.unmount()
    second.app.unmount()
  })

  it('creates one isolated query client per app', () => {
    const first = mountWith()
    const second = mountWith()

    const firstClient = first.app.runWithContext(useFrameworkQueryClient)
    const secondClient = second.app.runWithContext(useFrameworkQueryClient)

    firstClient.setQueryData(['users'], [{ id: 1 }])
    expect(secondClient.getQueryData(['users'])).toBeUndefined()
    first.app.unmount()
    second.app.unmount()
  })

  it('accepts an injected query client', () => {
    const { app } = mountWith()
    const client = app.runWithContext(useFrameworkQueryClient)
    app.unmount()

    const reused = mountWith({ queryClient: client })
    expect(reused.app.runWithContext(useFrameworkQueryClient)).toBe(client)
    reused.app.unmount()
  })

  it('applies adapter cache and retry limits to the created client', async () => {
    const { app } = mountWith({ adapters: { queryDefaults: { staleTime: 1234, retry: 3 } } })
    const client = app.runWithContext(useFrameworkQueryClient)
    const error = { status: 500 }
    const load = vi.fn(async () => { throw error })

    expect(client.getDefaultOptions().queries?.staleTime).toBe(1234)
    await expect(client.fetchQuery({ queryKey: ['failed-read'], queryFn: load, retryDelay: 0 })).rejects.toBe(error)
    expect(load).toHaveBeenCalledTimes(4)
    app.unmount()
  })
})
