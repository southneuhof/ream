import { createApp, h, nextTick, shallowReactive, type Component } from 'vue'
import { onTestFinished } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createResourceRuntime, type FrameworkAdaptersInput, type ResourceRuntime } from '../../../runtime'
import { FrameworkPlugin } from '../../../plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import { testAssetAdapter } from '../../inputs/__tests__/harness'
import type { RendererRegistriesInput } from '../../../renderers/registry'
import type { FrameworkUiDefaultsInput } from '../../../defaults/uiDefaults'
import type { FormExposed } from '../../../forms/contracts'

export type FormHandle = FormExposed<Record<string, unknown>, Record<string, unknown>>

export interface MountOptions {
  adapters?: FrameworkAdaptersInput
  runtime?: ResourceRuntime
  renderers?: RendererRegistriesInput
  uiDefaults?: FrameworkUiDefaultsInput
  slots?: Record<string, (scope: Record<string, unknown>) => unknown>
}

export function mountCore<TExposed = Record<string, unknown>>(
  component: Component,
  props: Record<string, unknown> | ((runtime: ResourceRuntime) => Record<string, unknown>),
  options: MountOptions = {},
) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  let exposed: TExposed | undefined
  const runtime = options.runtime ?? createResourceRuntime({
    adapters: { assets: testAssetAdapter, ...options.adapters },
    queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
  })
  const overrides = shallowReactive<Record<string, unknown>>({})
  const app = createApp({
    setup() {
      const boundProps = typeof props === 'function' ? props(runtime) : props
      const ref = (instance: unknown) => { exposed = instance as TExposed }
      return () => h(component, { ...boundProps, ...overrides, ref }, options.slots)
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', name: 'test-route', component: { render: () => null } }],
  })
  app.use(router).use(FrameworkPlugin, { runtime, renderers: options.renderers, uiDefaults: options.uiDefaults })
  let mounted = true
  app.onUnmount(() => { mounted = false })
  const unmount = () => { if (mounted) app.unmount(); host.remove() }
  onTestFinished(unmount)
  const mountErrors: unknown[] = []
  app.config.errorHandler = (error) => { mountErrors.push(error) }
  try {
    app.mount(host)
    if (mountErrors.length) throw mountErrors[0]
  } catch (error) {
    unmount()
    throw error
  } finally {
    app.config.errorHandler = undefined
  }
  return {
    app, router, host, runtime, unmount,
    setProps(patch: Record<string, unknown>) { Object.assign(overrides, patch); return nextTick() },
    exposed: () => exposed as TExposed & Record<string, unknown>,
    text: () => host.textContent ?? '',
    find: <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector),
    all: (selector: string) => [...host.querySelectorAll(selector)],
  }
}

export async function flush(times = 6) {
  for (let i = 0; i < times; i += 1) { await Promise.resolve(); await nextTick() }
}

export const fieldInput = (view: { host: HTMLElement }, key: string) =>
  view.host.querySelector<HTMLInputElement>(`[id$="-field-${key}"]`)!

export function setText(view: { host: HTMLElement }, key: string, value: string, inputType = 'insertText') {
  const input = fieldInput(view, key)
  input.value = value
  input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data: value || null }))
}
