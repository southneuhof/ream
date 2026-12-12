import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { z } from 'zod'
import type { FormFields } from '../../../forms/contracts'
import Form from '../../core/Form.vue'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import type { AssetAdapter, AssetValue } from '../../../assets/contracts'

type Asset = {
  kind: 'file'
  id: string
  url: string
  name: string
}

const schema = z.object({ file: z.custom<Asset | null>() })
const localFileSchema = z.object({
  file: z.custom<File | null>((value): value is File | null => value === null || (typeof File !== 'undefined' && value instanceof File)),
})
const multiSchema = z.object({ files: z.array(z.custom<Asset>()) })
const requiredFileSchema = z.object({ file: z.custom<Asset | null>().refine((value) => value !== null, 'Choose a file') })
const rejectedFileSchema = z.object({ file: z.custom<Asset | null>().refine((value) => value?.name === 'accepted.pdf', 'Choose an accepted file') })
type Input = z.input<typeof schema>
type MultiInput = z.input<typeof multiSchema>
type LocalFileInput = z.input<typeof localFileSchema>
const fields = { file: { label: 'File', renderer: 'file' } } satisfies FormFields<Input>
const multiFields = { files: { label: 'Files', renderer: 'file', props: { multi: true } } } satisfies FormFields<MultiInput>
const localFileFields = { file: { label: 'Source file', renderer: 'file', props: { mode: 'file', accept: ['.txt'] } } } satisfies FormFields<LocalFileInput>

function asset(name: string): Asset {
  return {
    kind: 'file',
    id: `/uploads/${name}`,
    url: `https://files.test/${name}`,
    name,
  }
}

function assetsFor(upload: AssetAdapter['upload'] = async () => asset('unused.pdf')): AssetAdapter {
  return {
    read(value) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null
      const candidate = value as Record<string, unknown>
      if (candidate.kind !== 'file' || typeof candidate.id !== 'string' || typeof candidate.url !== 'string' || typeof candidate.name !== 'string') return null
      return value as AssetValue
    },
    preview(value) {
      return { imageURL: value.url, thumbnailURL: value.url }
    },
    upload,
  }
}

const apps: App[] = []

async function settle() {
  await Promise.resolve()
  await nextTick()
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  await nextTick()
}

function selectFile(input: HTMLInputElement, file: File) {
  const transfer = new DataTransfer()
  transfer.items.add(file)
  Object.defineProperty(input, 'files', { configurable: true, value: transfer.files })
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('FileInput browser behavior', () => {
  it('restores a local File in a managed form without an asset adapter and submits its text', async () => {
    const baseline = new File(['baseline text'], 'baseline.txt', { type: 'text/plain' })
    const replacement = new File(['replacement text'], 'replacement.txt', { type: 'text/plain' })
    const model = ref<Partial<LocalFileInput>>({ file: baseline })
    const action = vi.fn(async (_payload: { fileText: string }) => undefined)
    const host = document.createElement('div')
    document.body.append(host)
    const Root = defineComponent({
      setup: () => () => h(Form, {
        schema: localFileSchema,
        fields: localFileFields,
        initialData: { file: baseline },
        modelValue: model.value,
        'onUpdate:modelValue': (value: Partial<LocalFileInput>) => { model.value = value },
        submit: async ({ file }: LocalFileInput) => file ? action({ fileText: await file.text() }) : undefined,
      }, {
        actions: ({ reset }: { reset: () => void }) => [
          h('button', { type: 'button', onClick: reset }, 'Restore'),
          h('button', { type: 'submit' }, 'Submit'),
        ],
      }),
    })
    const app = createApp(Root)
    app.use(FrameworkPlugin, { queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await settle()

    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
    selectFile(input, replacement)
    await settle()
    expect(model.value.file).toBe(replacement)

    const restore = [...host.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === 'Restore')!
    restore.click()
    await settle()
    expect(model.value.file).toBe(baseline)
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => {
      expect(action).toHaveBeenCalledWith({ fileText: 'baseline text' })
    })
  })

  it('accepts a dropped File in local mode without an asset adapter', async () => {
    const model = ref<Partial<LocalFileInput>>({ file: null })
    const host = document.createElement('div')
    document.body.append(host)
    const Root = defineComponent({
      setup: () => () => h(Form, {
        schema: localFileSchema,
        fields: localFileFields,
        initialData: { file: null },
        modelValue: model.value,
        'onUpdate:modelValue': (value: Partial<LocalFileInput>) => { model.value = value },
        submit: async () => undefined,
      }),
    })
    const app = createApp(Root)
    app.use(FrameworkPlugin, { queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await settle()

    const file = new File(['drop'], 'dropped.txt', { type: 'text/plain' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    const drop = new DragEvent('drop', { bubbles: true, dataTransfer: transfer })
    host.querySelector<HTMLElement>('.outline-dashed')!.dispatchEvent(drop)
    await settle()

    expect(model.value.file).toBe(file)
  })

  it('connects the form label and validation message to the file control', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const Root = defineComponent({
      setup: () => () => h(Form, {
        schema: requiredFileSchema,
        fields,
        initialData: { file: null },
        submit: async () => undefined,
      }),
    })
    const app = createApp(Root)
    app.use(FrameworkPlugin, { adapters: { assets: assetsFor() }, queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await settle()

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await settle()

    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
    const errorId = input.getAttribute('aria-describedby')
    expect(input.id).not.toBe('')
    expect(host.querySelector<HTMLLabelElement>('label[for]')?.htmlFor).toBe(input.id)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(errorId).not.toBeNull()
    expect(host.querySelector(`#${errorId}[role="alert"]`)?.textContent).toContain('Choose a file')
  })

  it('keeps the form control references after an uploaded asset replaces the drop zone', async () => {
    const upload = async () => asset('rejected.pdf')
    const host = document.createElement('div')
    document.body.append(host)
    const Root = defineComponent({
      setup: () => () => h(Form, {
        schema: rejectedFileSchema,
        fields,
        initialData: { file: null },
        submit: async () => undefined,
      }),
    })
    const app = createApp(Root)
    app.use(FrameworkPlugin, { adapters: { assets: assetsFor(upload) }, queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await settle()

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await settle()

    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
    const label = host.querySelector<HTMLLabelElement>('label[for]')!
    expect(input.getAttribute('aria-describedby')).not.toBeNull()
    selectFile(input, new File(['rejected'], 'rejected.pdf', { type: 'application/pdf' }))
    await settle()

    const errorId = input.getAttribute('aria-describedby')
    expect(host.querySelector<HTMLInputElement>('input[type="file"]')).toBe(input)
    expect(host.textContent).toContain('rejected.pdf')
    expect(label.htmlFor).toBe(input.id)
    expect(input.id).not.toBe('')
    expect(errorId).not.toBeNull()
    expect(host.ownerDocument.getElementById(input.id)).toBe(input)
    expect(host.ownerDocument.getElementById(errorId!)?.getAttribute('role')).toBe('alert')
    expect(host.ownerDocument.getElementById(errorId!)?.textContent).toContain('Choose an accepted file')
  })

  it('uploads sequential multi-file selections and keeps the add controls available', async () => {
    let uploadCount = 0
    const upload = vi.fn(async () => asset(uploadCount++ === 0 ? 'first.pdf' : 'second.pdf'))
    const model = ref<Partial<MultiInput>>({ files: [] })
    const host = document.createElement('div')
    document.body.append(host)
    const Root = defineComponent({
      setup: () => () => h(Form, {
        schema: multiSchema,
        fields: multiFields,
        initialData: { files: [] },
        modelValue: model.value,
        'onUpdate:modelValue': (value: Partial<MultiInput>) => { model.value = value },
      }),
    })
    const app = createApp(Root)
    app.use(FrameworkPlugin, { adapters: { assets: assetsFor(upload) }, queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await settle()

    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
    selectFile(input, new File(['first'], 'first.pdf', { type: 'application/pdf' }))
    await settle()

    expect(model.value.files).toEqual([asset('first.pdf')])
    expect(host.textContent).toContain('first.pdf')
    expect(host.textContent).toContain('Drop files here')
    expect(host.querySelector('input[type="file"]')).toBe(input)
    expect(input.disabled).toBe(false)

    selectFile(input, new File(['second'], 'second.pdf', { type: 'application/pdf' }))
    await settle()

    expect(upload).toHaveBeenCalledTimes(2)
    expect(model.value.files).toEqual([asset('first.pdf'), asset('second.pdf')])
    expect(host.textContent).toContain('first.pdf')
    expect(host.textContent).toContain('second.pdf')
    expect(host.textContent).toContain('Drop files here')
  })

  it('blocks button and Enter submission during a deferred upload, then submits once', async () => {
    let resolveUpload!: (value: Asset) => void
    const upload = () => new Promise<Asset>((resolve) => { resolveUpload = resolve })
    const submit = vi.fn(async () => undefined)
    const stored = asset('stored.pdf')
    const uploadFormSchema = schema.extend({ notes: z.string() })
    const notesValue = 'Retain the signed copy'
    const model = ref<z.input<typeof uploadFormSchema>>({ file: null, notes: notesValue })
    const host = document.createElement('div')
    document.body.append(host)
    const Root = defineComponent({
      setup: () => () => h(Form, {
        schema: uploadFormSchema,
        fields: { ...fields, notes: { renderer: 'text', label: 'Notes' } },
        modelValue: model.value,
        'onUpdate:modelValue': (value: z.input<typeof uploadFormSchema>) => { model.value = value },
        submit,
      }),
    })
    const app = createApp(Root)
    app.use(FrameworkPlugin, { adapters: { assets: assetsFor(upload) }, queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await settle()

    selectFile(host.querySelector<HTMLInputElement>('input[type="file"]')!, new File(['first'], 'first.pdf', { type: 'application/pdf' }))
    await settle()

    const form = host.querySelector('form')!
    const button = host.querySelector<HTMLButtonElement>('button[type="submit"]')!
    const notes = host.querySelector<HTMLInputElement>('input[type="text"]')!
    expect(button.disabled).toBe(true)

    button.click()
    await userEvent.click(notes)
    await userEvent.keyboard('{Enter}')
    form.requestSubmit()
    await settle()
    expect(submit).not.toHaveBeenCalled()

    resolveUpload(stored)
    await settle()
    expect(button.disabled).toBe(false)
    expect(model.value.file).toEqual(stored)
    expect(host.textContent).toContain(stored.name)
    expect(submit).not.toHaveBeenCalled()

    await userEvent.keyboard('{Enter}')
    await settle()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]?.[0]).toEqual({ file: stored, notes: notesValue })
  })
})
