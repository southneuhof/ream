import { createApp, defineComponent, h, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import type { AssetValue } from '../../assets/index'
import type { CollectionResult } from '../../contracts'
import { FrameworkPlugin } from '../../plugin'
import AssetPicker from '../AssetPicker.vue'
import { FileManagerPlugin, useFileManager, useOptionalFileManager, type FileManagerPluginOptions, type ManagedAsset } from '../index'

const options: FileManagerPluginOptions = {
  root: 'opaque-root',
  operations: { list: async () => ({ data: [] }) },
  values: {
    fromModel: async () => undefined,
    toModel: async (asset: ManagedAsset): Promise<AssetValue> => ({ kind: 'file', id: asset.id, url: asset.previewUrl ?? 'https://assets.test/file', name: asset.name }),
  },
}

const mountPicker = (list: FileManagerPluginOptions['operations']['list'], uiDefaults?: { retryLabel: string }) => {
  const host = document.createElement('div')
  const app = createApp(AssetPicker).use(FrameworkPlugin, { uiDefaults }).use(FileManagerPlugin, { ...options, operations: { list } })
  app.mount(host)
  const button = (name: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === name)
  return { host, app, button }
}

describe('FileManagerPlugin', () => {
  it('requires FrameworkPlugin, isolates app config, and supports optional injection', () => {
    expect(() => createApp(defineComponent(() => () => h('div'))).use(FileManagerPlugin, options))
      .toThrow('Install FrameworkPlugin before FileManagerPlugin')
    const Read = defineComponent({ setup: () => () => h('div', useFileManager().root) })
    const apps = ['opaque-root', 'second-root'].map((root) => {
      const host = document.createElement('div')
      const app = createApp(Read).use(FrameworkPlugin, {}).use(FileManagerPlugin, { ...options, root })
      app.mount(host)
      return { app, host }
    })
    expect(apps.map((e) => e.host.textContent)).toEqual(['opaque-root', 'second-root'])
    apps.forEach((e) => e.app.unmount())

    let optional: ReturnType<typeof useOptionalFileManager>
    const app = createApp(defineComponent({ setup() { optional = useOptionalFileManager(); return () => h('div') } })).use(FrameworkPlugin, {})
    app.mount(document.createElement('div'))
    expect(optional).toBeUndefined()
    app.unmount()
  })

  it('retries failed folder loads and ignores stale folder responses after navigation', async () => {
    let attempts = 0
    const retry = mountPicker(({ parentId }) => {
      if (parentId === options.root) return { data: [{ id: 'reports', kind: 'folder', name: 'Reports' }] }
      if (++attempts === 1) throw new Error('Folder unavailable')
      return { data: [{ id: 'r', kind: 'file', name: 'Report.pdf' }] }
    }, { retryLabel: 'Reload folder' })
    try {
      await vi.waitFor(() => expect(retry.button('Reports')).toBeDefined())
      retry.button('Reports')!.click()
      await vi.waitFor(() => expect(retry.host.querySelector('[role="alert"]')?.textContent).toContain('Folder unavailable'))
      retry.button('Reload folder')!.click()
      await vi.waitFor(() => expect(retry.button('Report.pdf')).toBeDefined())
    } finally { retry.app.unmount() }

    const requests = new Map<string, { signal?: AbortSignal; complete: (r: CollectionResult<ManagedAsset>) => void }>()
    const stale = mountPicker(({ parentId, signal }) => {
      if (parentId === options.root) return { data: [{ id: 'first', kind: 'folder', name: 'First' }, { id: 'second', kind: 'folder', name: 'Second' }] }
      return new Promise((complete) => requests.set(parentId!, { signal, complete }))
    })
    try {
      await vi.waitFor(() => expect(stale.button('First')).toBeDefined())
      stale.button('First')!.click()
      stale.button('Second')!.click()
      expect(requests.get('first')?.signal?.aborted).toBe(true)
      requests.get('second')!.complete({ data: [{ id: 'cur', kind: 'file', name: 'Current.pdf' }] })
      await vi.waitFor(() => expect(stale.host.textContent).toContain('Current.pdf'))
      requests.get('first')!.complete({ data: [{ id: 'old', kind: 'file', name: 'Old.pdf' }] })
      await nextTick()
      expect(stale.host.textContent).not.toContain('Old.pdf')
    } finally { stale.app.unmount() }
  })
})
