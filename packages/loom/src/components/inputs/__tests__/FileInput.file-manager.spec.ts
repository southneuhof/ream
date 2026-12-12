import { z } from 'zod'
import Form from '../../core/Form.vue'
import { defineForm } from '../../../forms/defineForm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import type { AssetAdapter, AssetValue } from '../../../assets/contracts'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import FileManagerInput from '../../composites/form-inputs/FileManager/FileManagerInput.vue'
import { FileManagerPlugin, type FileManagerPluginOptions, type ManagedAsset } from '../../../file-manager'
import FileInput from '../FileInput.vue'
import ImageInput from '../ImageInput.vue'

const stored: AssetValue = {
  kind: 'file',
  id: 'uploads/report.pdf',
  url: 'https://files.test/report.pdf',
  name: 'report.pdf',
  mimeType: 'application/pdf',
}
const managed: ManagedAsset = {
  kind: 'file',
  id: stored.id,
  name: stored.name,
  mimeType: stored.mimeType,
  previewUrl: stored.url,
}
const secondStored: AssetValue = {
  kind: 'file',
  id: 'uploads/photo.png',
  url: 'https://files.test/photo.png',
  name: 'photo.png',
  mimeType: 'image/png',
}
const secondManaged: ManagedAsset = {
  kind: 'file',
  id: secondStored.id,
  name: secondStored.name,
  mimeType: secondStored.mimeType,
  previewUrl: secondStored.url,
}
const thirdStored: AssetValue = {
  kind: 'file',
  id: 'uploads/avatar.png',
  url: 'https://files.test/avatar.png',
  name: 'avatar.png',
  mimeType: 'image/png',
}
const thirdManaged: ManagedAsset = {
  kind: 'file',
  id: thirdStored.id,
  name: thirdStored.name,
  mimeType: thirdStored.mimeType,
  previewUrl: thirdStored.url,
}
const apps: App[] = []

function assetAdapter(read: AssetAdapter['read']): AssetAdapter {
  return {
    read,
    preview: (asset) => ({ imageURL: asset.url, thumbnailURL: asset.url }),
    upload: async () => stored,
  }
}

function readFixture(value: unknown): AssetValue | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const id = Reflect.get(value, 'id')
  return [stored, secondStored, thirdStored].find((item) => item.id === id) ?? null
}

function fileManagerOptions(toModel: FileManagerPluginOptions['values']['toModel']): FileManagerPluginOptions {
  return {
    root: 'uploads/',
    operations: { list: async () => ({ data: [managed, secondManaged, thirdManaged] }) },
    values: { fromModel: () => managed, toModel },
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise })
  return { promise, resolve }
}

async function flush() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await Promise.resolve()
    await nextTick()
  }
}

function findButton(label: string) {
  return [...document.body.querySelectorAll<HTMLButtonElement>('button')]
    .find((button) => button.textContent?.includes(label))
}

function findMenuItem(label: string) {
  return [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    .find((item) => item.textContent?.includes(label))
}

function openSourceMenu(button: HTMLButtonElement | undefined) {
  button?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('FileManager asset selection', () => {
  it('renders a direct invalid asset error through BaseInput', async () => {
    const invalid: AssetValue = { ...stored, id: 'uploads/missing.pdf' }
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileManagerInput, { modelValue: invalid }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions(async () => stored))
    app.mount(host)
    apps.push(app)
    await flush()

    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Invalid asset value.')
    expect(host.querySelector('button')?.textContent).toContain('Choose file')
  })

  it('keeps direct asset provider failures visible', async () => {
    const options = fileManagerOptions(async () => stored)
    options.values.fromModel = async () => { throw new Error('Asset lookup failed.') }
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileManagerInput, { modelValue: stored }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, options)
    app.mount(host)
    apps.push(app)
    await flush()

    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Asset lookup failed.')
    expect(host.querySelector('button')?.textContent).toContain('Choose file')
  })

  it('commits the canonical asset after a FileInput picker selection', async () => {
    const selection = { ...stored, name: 'Picker label.pdf' }
    const model = ref<AssetValue | null>(null)
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileInput, {
        modelValue: model.value,
        'onUpdate:modelValue': (value: AssetValue | null) => { model.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions(async () => selection))
    app.mount(host)
    apps.push(app)
    await flush()

    const sourceButton = findButton('Choose file source')
    expect(sourceButton).toBeDefined()
    openSourceMenu(sourceButton)
    await flush()
    const pickerItem = findMenuItem('Choose from file manager')
    expect(pickerItem).toBeDefined()
    pickerItem?.click()
    await vi.waitFor(() => expect(findButton(stored.name), document.body.textContent).toBeDefined())
    await flush()
    const assetButton = findButton(stored.name)
    expect(assetButton, document.body.textContent).toBeDefined()
    assetButton?.click()
    await flush()

    expect(model.value).toEqual(stored)
    expect(host.textContent).toContain(stored.name)
  })

  it('selects a stored asset through the standalone FileManagerInput', async () => {
    const model = ref<AssetValue | null>(null)
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileManagerInput, {
        modelValue: model.value,
        'onUpdate:modelValue': (value: AssetValue | null) => { model.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions(async () => stored))
    app.mount(host)
    apps.push(app)
    await flush()

    const trigger = findButton('Choose file')
    expect(trigger).toBeDefined()
    trigger?.click()
    await vi.waitFor(() => expect(findButton(stored.name)).toBeDefined())
    findButton(stored.name)?.click()
    await flush()

    expect(model.value).toEqual(stored)
    expect(host.textContent).toContain(stored.name)
  })

  it('keeps the FileManagerInput picker open after a conversion error', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const update = vi.fn()
    const app = createApp({
      render: () => h(FileManagerInput, { modelValue: null, 'onUpdate:modelValue': update }),
    })
    app.use(FrameworkPlugin, { adapters: { assets: assetAdapter(readFixture) } })
    app.use(FileManagerPlugin, fileManagerOptions(async () => { throw new Error('Could not convert the asset.') }))
    app.mount(host)
    apps.push(app)

    findButton('Choose file')?.click()
    await vi.waitFor(() => expect(findButton(stored.name)).toBeDefined())
    findButton(stored.name)?.click()
    await vi.waitFor(() => {
      expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
      expect(host.querySelector('[role="alert"]')?.textContent).toBe('Could not convert the asset.')
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('blocks form submission until the FileManagerInput conversion finishes', async () => {
    const conversion = deferred<AssetValue>()
    const submit = vi.fn()
    const form = defineForm({
      schema: z.object({ attachment: z.custom<AssetValue>() }),
      fields: {},
      submit,
    })
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp({
      render: () => h(Form, {
        ...form, fields: { attachment: { renderer: FileManagerInput } },
      }),
    })
    app.use(FrameworkPlugin, { adapters: { assets: assetAdapter(readFixture) } })
    app.use(FileManagerPlugin, fileManagerOptions(() => conversion.promise))
    app.mount(host)
    apps.push(app)

    findButton('Choose file')?.click()
    await vi.waitFor(() => expect(findButton(stored.name)).toBeDefined())
    findButton(stored.name)?.click()
    await flush()
    const send = () => host.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    send()
    await flush()
    expect(submit).not.toHaveBeenCalled()
    conversion.resolve(stored)
    await vi.waitFor(() => expect(host.querySelector('form')?.textContent).toContain(stored.name))
    send()
    await vi.waitFor(() => expect(submit).toHaveBeenCalledWith({ attachment: stored }, expect.any(Object)))
  })

  it('does not commit a pending FileManager selection after disable', async () => {
    let resolveModel!: (value: AssetValue) => void
    const model = ref<AssetValue | null>(null)
    const disabled = ref(false)
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileManagerInput, {
        modelValue: model.value,
        disabled: disabled.value,
        'onUpdate:modelValue': (value: AssetValue | null) => { model.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter((value) => value === stored ? stored : null) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions(() => new Promise((resolve) => { resolveModel = resolve })))
    app.mount(host)
    apps.push(app)
    await flush()

    const trigger = findButton('Choose file')
    expect(trigger).toBeDefined()
    trigger?.click()
    await vi.waitFor(() => expect(findButton(stored.name)).toBeDefined())
    const assetButton = findButton(stored.name)
    expect(assetButton).toBeDefined()
    assetButton?.click()
    await flush()
    disabled.value = true
    await flush()
    resolveModel(stored)
    await flush()

    expect(model.value).toBeNull()
  })

  it('does not commit a pending FileInput asset-picker selection after disable', async () => {
    let resolveModel!: (value: AssetValue) => void
    const model = ref<AssetValue | null>(null)
    const disabled = ref(false)
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileInput, {
        modelValue: model.value,
        disabled: disabled.value,
        'onUpdate:modelValue': (value: AssetValue | null) => { model.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter((value) => value === stored ? stored : null) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions(() => new Promise((resolve) => { resolveModel = resolve })))
    app.mount(host)
    apps.push(app)
    await flush()

    const sourceButton = findButton('Choose file source')
    expect(sourceButton).toBeDefined()
    openSourceMenu(sourceButton)
    await flush()
    const pickerItem = findMenuItem('Choose from file manager')
    expect(pickerItem).toBeDefined()
    pickerItem?.click()
    await vi.waitFor(() => expect(findButton(stored.name)).toBeDefined())
    const assetButton = findButton(stored.name)
    expect(assetButton).toBeDefined()
    assetButton?.click()
    await flush()

    disabled.value = true
    await flush()
    resolveModel(stored)
    await flush()

    expect(model.value).toBeNull()
  })

  it('preserves an external FileInput model replacement while a selection is pending', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<AssetValue>>>()
    const model = ref<AssetValue[]>([])
    const updates: Array<AssetValue | AssetValue[] | null> = []
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileInput, {
        multi: true,
        modelValue: model.value,
        'onUpdate:modelValue': (value: AssetValue | AssetValue[] | null) => { updates.push(value); if (Array.isArray(value)) model.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions((asset) => {
      const request = deferred<AssetValue>()
      pending.set(asset.id, request)
      return request.promise
    }))
    app.mount(host)
    apps.push(app)
    await flush()

    openSourceMenu(findButton('Choose file source'))
    await flush()
    findMenuItem('Choose from file manager')?.click()
    await vi.waitFor(() => expect(findButton(stored.name), document.body.textContent).toBeDefined())
    findButton(stored.name)?.click()
    expect([...pending.keys()]).toEqual([stored.id])

    model.value = [secondStored]
    await flush()
    pending.get(stored.id)?.resolve(stored)
    await flush()

    expect(model.value).toEqual([secondStored])
    expect(updates).toEqual([])
  })

  it('preserves an external ImageInput model replacement while a selection is pending', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<AssetValue>>>()
    const imageModel = ref<AssetValue[]>([])
    const updates: Array<AssetValue | AssetValue[] | null> = []
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(ImageInput, {
        multi: true,
        modelValue: imageModel.value,
        'onUpdate:modelValue': (value: AssetValue | AssetValue[] | null) => { updates.push(value); if (Array.isArray(value)) imageModel.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions((asset) => {
      const request = deferred<AssetValue>()
      pending.set(asset.id, request)
      return request.promise
    }))
    app.mount(host)
    apps.push(app)
    await flush()

    const source = host.querySelector<HTMLButtonElement>('[aria-label="Choose image source"]')
    expect(source, host.textContent).not.toBeNull()
    openSourceMenu(source ?? undefined)
    await flush()
    expect(findMenuItem('Choose from file manager')).toBeDefined()
    findMenuItem('Choose from file manager')?.click()
    await vi.waitFor(() => expect(findButton(secondStored.name)).toBeDefined())
    findButton(secondStored.name)?.click()
    expect([...pending.keys()]).toEqual([secondStored.id])

    imageModel.value = [thirdStored]
    await flush()
    pending.get(secondStored.id)?.resolve(secondStored)
    await flush()
    expect(imageModel.value).toEqual([thirdStored])
    expect(updates).toEqual([])
  })

  it('preserves an external FileManagerInput model replacement while a selection is pending', async () => {
    const pending = new Map<string, ReturnType<typeof deferred<AssetValue>>>()
    const model = ref<AssetValue[]>([])
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(FileManagerInput, {
        multi: true,
        modelValue: model.value,
        'onUpdate:modelValue': (value: AssetValue | AssetValue[] | null) => { if (Array.isArray(value)) model.value = value },
      }),
    }))
    app.use(FrameworkPlugin, {
      adapters: { assets: assetAdapter(readFixture) },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    app.use(FileManagerPlugin, fileManagerOptions((asset) => {
      const request = deferred<AssetValue>()
      pending.set(asset.id, request)
      return request.promise
    }))
    app.mount(host)
    apps.push(app)
    await flush()

    findButton('Choose file')?.click()
    await vi.waitFor(() => expect(findButton(stored.name)).toBeDefined())
    findButton(stored.name)?.click()
    expect([...pending.keys()]).toEqual([stored.id])

    model.value = [secondStored]
    await flush()
    pending.get(stored.id)?.resolve(stored)
    await flush()

    expect(model.value).toEqual([secondStored])
  })
})
