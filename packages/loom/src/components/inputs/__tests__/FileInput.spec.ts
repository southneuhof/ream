import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { AssetAdapter, AssetValue } from '../../../assets/index'
import type { UploadContext } from '../../../contracts'
import Form from '../../core/Form.vue'
import { flush, mountCore } from '../../core/__tests__/harness'
import FileInput from '../FileInput.vue'
import { asset, dropFile, mountInput, selectFiles, testAssetAdapter } from './harness'

const pdf = (name = 'first.pdf') => new File(['receipt'], name, { type: 'application/pdf' })
const text = (name = 'source.txt') => new File(['content'], name, { type: 'text/plain' })
const first = asset('first.pdf')
const second = asset('second.pdf')
const adapters = (upload: AssetAdapter['upload']) => ({ assets: { ...testAssetAdapter, upload } })
const removeButton = (host: HTMLElement, label = 'Remove') => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!

function pendingUploads() {
  const requests: Array<ReturnType<typeof Promise.withResolvers<AssetValue>> & UploadContext> = []
  const upload = vi.fn((_f: Blob, ctx: UploadContext) => { const req = { ...Promise.withResolvers<AssetValue>(), ...ctx }; requests.push(req); return req.promise })
  return { requests, upload }
}

describe('FileInput', () => {
  it('handles local mode transform, native input reset, and invalid type or limit rejection', async () => {
    const transformed = text('normalized.txt')
    const transform = vi.fn(async () => transformed)
    const view = mountInput(FileInput, { model: null, framework: false, props: { mode: 'file', accept: ['.txt'], transform } })
    const input = view.find<HTMLInputElement>('input[type=file]')
    Object.defineProperty(input, 'value', { configurable: true, writable: true, value: 'source.txt' })
    selectFiles(view.host, text())
    expect(input.value).toBe('')
    await view.flush()
    expect(view.model.value).toBe(transformed)
    selectFiles(view.host, pdf())
    await view.flush()
    expect(transform).toHaveBeenCalledOnce()
    expect(view.host.textContent).toContain('not accepted')

    const multi = mountInput(FileInput, { model: [text('a.txt')], framework: false, props: { mode: 'file', multi: true, accept: ['.txt'], limit: 2 } })
    selectFiles(multi.host, text('b.txt'), text('c.txt'))
    await multi.flush()
    expect(multi.model.value).toHaveLength(1)
    expect(multi.host.textContent).toContain('no more than 2 files')
  })

  it('tracks upload progress, locks single selection, aborts canceled work, and rejects invalid results', async () => {
    const { requests, upload } = pendingUploads()
    const view = mountInput(FileInput, { model: null, props: { upload, destination: 'receipts' } })
    selectFiles(view.host, pdf())
    selectFiles(view.host, pdf(second.name))
    await view.flush()
    expect(upload).toHaveBeenCalledOnce()
    expect(requests[0].destination).toBe('receipts')
    expect(view.find<HTMLInputElement>('input[type=file]').disabled).toBe(true)
    requests[0].onProgress!({ loaded: 25, total: 100 })
    await view.flush()
    expect(view.find('[role=status]').textContent).toContain('25%')
    requests[0].resolve(first)
    await view.flush()
    expect(view.model.value).toEqual(first)

    const work = Promise.withResolvers<AssetValue>()
    const abortable = vi.fn((_f: Blob, { signal }: UploadContext) => work.promise)
    const canceled = mountInput(FileInput, { model: null, props: { upload: abortable } })
    selectFiles(canceled.host, pdf())
    await canceled.flush()
    await new Promise<void>((r) => requestAnimationFrame(() => r()))
    canceled.host.querySelector<HTMLButtonElement>('[aria-label="Remove pending upload"]')!.click()
    await flush()
    expect(abortable.mock.calls[0][1].signal?.aborted).toBe(true)
    work.resolve(asset('late.pdf'))
    await canceled.flush()
    expect(canceled.model.value).toBeNull()

    const bad = mountInput(FileInput, { model: null, props: { upload: async () => 'bad-result' } })
    selectFiles(bad.host, pdf())
    await bad.flush()
    expect(bad.host.textContent).toContain('invalid asset')
  })

  it('preserves multi-file ordering, blocks disabled drop, and handles form pending, errors, and hiding', async () => {
    const { requests, upload } = pendingUploads()
    const view = mountInput<AssetValue[]>(FileInput, { model: [], props: { multi: true }, adapters: adapters(upload) })
    selectFiles(view.host, pdf(), pdf(second.name))
    await view.flush()
    requests[1].resolve(second)
    await view.flush()
    requests[0].resolve(first)
    await view.flush()
    expect(view.model.value).toEqual([first, second])
    removeButton(view.host).click()
    await view.flush()
    expect(view.model.value).toEqual([second])
    view.setProps({ disabled: true })
    await view.flush()
    dropFile(view.find('.outline-dashed'), pdf('blocked.pdf'))
    await view.flush()
    expect(upload).toHaveBeenCalledTimes(2)
    view.cleanup()

    const invalid = mountInput(FileInput, { model: [first, 'old-key'], props: { multi: true } })
    removeButton(invalid.host, 'Remove invalid value').click()
    await invalid.flush()
    expect(invalid.model.value).toEqual([first])
    invalid.cleanup()

    const formUploads = pendingUploads()
    const submit = vi.fn(async () => undefined)
    const show = ref(true)
    const formView = mountCore(Form, {
      schema: z.object({ toggle: z.string(), files: z.array(z.custom<AssetValue>()).optional() }),
      fields: { toggle: { renderer: 'text' }, files: () => ({ renderer: 'file', props: { multi: true }, visible: show.value }) },
      initialData: { toggle: '', files: [] }, submit,
    }, { adapters: adapters(formUploads.upload) })
    const form = formView.exposed() as { inputPending: boolean; submit: () => Promise<void> }
    await flush()
    selectFiles(formView.host, pdf(), pdf(second.name))
    await flush()
    expect(form.inputPending).toBe(true)
    await form.submit()
    expect(submit).not.toHaveBeenCalled()
    formUploads.requests[0].reject(new Error('first failed'))
    formUploads.requests[1].resolve(second)
    await flush()
    expect(formView.text()).toContain('first failed')
    await form.submit()
    expect(submit).not.toHaveBeenCalled()

    selectFiles(formView.host, pdf('recovery.pdf'))
    await flush()
    const recovery = asset('recovery.pdf')
    formUploads.requests[2].resolve(recovery)
    await flush()
    await form.submit()
    expect(submit).toHaveBeenCalledWith({ toggle: '', files: [second, recovery] }, expect.anything())

    selectFiles(formView.host, pdf('hide.pdf'))
    await flush()
    show.value = false
    await flush()
    expect(form.inputPending).toBe(false)
  })
})
