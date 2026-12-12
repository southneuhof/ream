import { createApp, defineComponent, h, nextTick, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createResourceRuntime, type ResourceRuntime } from '../../../adapters/resourceRuntime'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import type { FrameworkAdaptersInput } from '../../../adapters/projectAdapters'
import { testAssetAdapter } from '../../inputs/__tests__/harness'
import type { RendererRegistriesInput } from '../../../renderers/registry'
import type { FrameworkUiDefaultsInput } from '../../../defaults/uiDefaults'

export interface MountOptions {
  adapters?: FrameworkAdaptersInput
  runtime?: ResourceRuntime
  renderers?: RendererRegistriesInput
  uiDefaults?: FrameworkUiDefaultsInput
  slots?: Record<string, (scope: Record<string, unknown>) => unknown>
}

export function mountCore(component: Component, props: Record<string, unknown> | ((runtime: ResourceRuntime) => Record<string, unknown>), options: MountOptions = {}) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  let exposed: Record<string, unknown> | undefined

  const runtime = options.runtime ?? createResourceRuntime({
    adapters: { assets: testAssetAdapter, ...options.adapters },
    queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
  })
  const app = createApp(
    defineComponent({
      setup() {
        const boundProps = typeof props === 'function' ? props(runtime) : props
        return () =>
          h(component, { ...boundProps, ref: (instance: unknown) => (exposed = instance as Record<string, unknown>) }, options.slots)
      },
    }),
  )
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', name: 'test-route', component: { render: () => null } }],
  })
  app.use(router)
  app.use(FrameworkPlugin, {
    runtime,
    renderers: options.renderers,
    uiDefaults: options.uiDefaults,
  })
  const mountErrors: unknown[] = []
  app.config.errorHandler = (error) => { mountErrors.push(error) }
  try {
    app.mount(host)
    if (mountErrors.length) throw mountErrors[0]
  } catch (error) {
    app.unmount()
    host.remove()
    throw error
  } finally {
    app.config.errorHandler = undefined
  }

  return {
    app,
    router,
    host,
    exposed: () => exposed!,
    text: () => host.textContent ?? '',
    find: <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector),
    all: (selector: string) => [...host.querySelectorAll(selector)],
    unmount: () => {
      app.unmount()
      host.remove()
    },
  }
}

export async function flush(times = 6) {
  for (let attempt = 0; attempt < times; attempt += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

export function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}
