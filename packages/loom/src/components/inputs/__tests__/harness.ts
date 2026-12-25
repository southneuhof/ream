import { onTestFinished } from 'vitest'
import { createApp, h, nextTick, ref, shallowRef, type Component } from 'vue'
import type { QueryClient } from '@tanstack/vue-query'
import { FrameworkPlugin } from '../../../plugin'
import type { FrameworkAdaptersInput } from '../../../runtime'
import type { AssetAdapter, AssetValue } from '../../../assets/index'

export const testAssetAdapter: AssetAdapter = {
  read(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const a = value as Record<string, unknown>
    return a.kind === 'file' && typeof a.id === 'string' && typeof a.url === 'string' && typeof a.name === 'string'
      ? (value as AssetValue)
      : null
  },
  preview: (item) => ({ imageURL: item.url, thumbnailURL: item.url }),
  async upload() { throw new Error('Test asset upload is not configured.') },
}

export function mountInput<T>(component: Component, options: {
  model: T
  props?: Record<string, unknown>
  adapters?: FrameworkAdaptersInput
  queryClient?: QueryClient
  idPrefix?: string
  framework?: boolean
  slots?: Record<string, (scope: Record<string, unknown>) => unknown>
  onUpdate?: (value: T) => void
}) {
  const model = ref(options.model)
  const props = shallowRef(options.props ?? {})
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({
    render: () => h(component, {
      ...props.value,
      modelValue: model.value,
      'onUpdate:modelValue': (value: T) => { model.value = value; options.onUpdate?.(value) },
    }, options.slots),
  })
  if (options.framework !== false) {
    app.use(FrameworkPlugin, { adapters: { assets: testAssetAdapter, ...options.adapters }, queryClient: options.queryClient })
  }
  if (options.idPrefix) app.config.idPrefix = options.idPrefix
  app.mount(host)
  let active = true
  const cleanup = () => { if (!active) return; active = false; app.unmount(); host.remove() }
  onTestFinished(cleanup)
  return {
    app, host, model, cleanup,
    find: <E extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<E>(selector)!,
    click: (label: string) => host.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click(),
    setProps(value: Record<string, unknown>) { props.value = { ...props.value, ...value } },
    async flush() { await Promise.resolve(); await nextTick(); await Promise.resolve(); await nextTick() },
  }
}

export const asset = (name: string): AssetValue =>
  ({ kind: 'file', id: `/uploads/${name}`, url: `https://files.test/${name}`, name })

export function selectFiles(host: HTMLElement, ...files: File[]) {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: files })
  input.dispatchEvent(new Event('change'))
}

export function dropFile(element: Element, file: File) {
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
  element.dispatchEvent(drop)
}

export async function frame(times = 4) {
  for (let i = 0; i < times; i += 1) {
    await nextTick()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    await nextTick()
  }
}
