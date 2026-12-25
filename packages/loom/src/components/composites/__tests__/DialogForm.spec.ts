import { h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { toast } from 'vue-sonner'
import type { FormFields, FormSubmission } from '../../../forms/contracts'
import type { DialogFormCloseContext } from '../../../forms/props'
import { defineForm } from '../../../forms/defineForm'
import { WriteRefreshError } from '../../../contracts'
import DialogForm from '../DialogForm.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

const schema = z.object({ name: z.string() })
type Input = z.input<typeof schema>
const fields = { name: { renderer: 'text' } } satisfies FormFields<Input>
type DialogHandle = { submit(): Promise<void>; postWriteError?: unknown }

function mount(props: Record<string, unknown> = {}) {
  const open = ref(props.open !== false)
  const dialog = ref<DialogHandle>()
  const submissions: FormSubmission<Input, unknown>[] = []
  const errors: unknown[] = []
  const openUpdates: boolean[] = []
  mountCore({
    render: () => h(DialogForm, {
      schema, fields, submit: async () => 'saved', ...props, open: open.value, ref: dialog,
      'onUpdate:open': (v: boolean) => { openUpdates.push(v); open.value = v },
      onSubmitted: (s: FormSubmission<Input, unknown>) => submissions.push(s),
      onError: (e: unknown) => errors.push(e),
    }),
  }, {})
  return { open, dialog, submissions, errors, openUpdates, async show(v: boolean) { open.value = v; await flush(10) } }
}

const visible = () => document.querySelector('[role="dialog"][data-open]')
const input = () => document.querySelector<HTMLInputElement>('[role="dialog"] input')!
const button = (label: string) => [...document.querySelectorAll('button')].find((n) => n.textContent?.trim() === label || n.getAttribute('aria-label') === label)!
const click = async (label: string) => { button(label).click(); await flush() }

afterEach(() => vi.restoreAllMocks())

describe('DialogForm', () => {
  it('uses submit override, forwards WriteRefreshError once, and closes', async () => {
    const original = vi.fn(async () => 'original')
    const view = mount({ ...defineForm({ schema, fields, submit: original }), submit: async () => 'effective', initialData: { name: 'Ada' } })
    await flush()
    await click('Submit')
    expect(original).not.toHaveBeenCalled()
    expect(view.submissions.map((s) => s.result)).toEqual(['effective'])
    expect(visible()).toBeNull()

    const result = { id: 'two', name: 'Saved' }
    const failure = new WriteRefreshError('create', 'roles', result, async () => {}, new Error('Refresh failed.'))
    vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const refreshView = mount({ submit: vi.fn().mockRejectedValue(failure), initialData: { name: 'Saved' } })
    await flush()
    await refreshView.dialog.value!.submit()
    await flush()
    expect(refreshView.submissions).toEqual([{ result, values: { name: 'Saved' }, refreshError: failure }])
    expect(refreshView.openUpdates).toEqual([false])
  })

  it('guards dirty close with beforeClose, handles rejection, and ignores stale approvals', async () => {
    const decision = Promise.withResolvers<boolean>()
    const beforeClose = vi.fn<(_: DialogFormCloseContext) => Promise<boolean>>()
      .mockReturnValueOnce(decision.promise).mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('Check failed.')).mockResolvedValueOnce(true)
    const view = mount({ beforeClose })
    await flush()
    input().value = 'Ada'
    input().dispatchEvent(new Event('input', { bubbles: true }))
    await click('Cancel')
    expect(beforeClose).toHaveBeenCalledExactlyOnceWith({ reason: 'cancel', dirty: true, submitting: false, validating: false })
    expect(button('Cancel').disabled).toBe(true)
    await click('Close')
    expect(beforeClose).toHaveBeenCalledOnce()

    await view.show(false)
    await view.show(true)
    decision.resolve(true)
    await flush()
    expect(visible()).not.toBeNull()
    await click('Close')
    expect(visible()).not.toBeNull()
    await click('Close')
    expect(view.errors).toEqual([expect.objectContaining({ message: 'Check failed.' })])
    await click('Close')
    expect(view.openUpdates).toEqual([false])
  })

  it('keeps post-write warnings visible, reloads on reopen, and isolates late saves', async () => {
    const postWrite = mount({ submit: async () => { throw Object.assign(new Error('Unconfirmed'), { postWrite: true }) }, initialData: { name: 'Ada' } })
    await flush()
    await postWrite.dialog.value!.submit()
    await flush()
    expect(button('Submit').disabled).toBe(true)
    expect(button('Cancel').disabled).toBe(false)
    await postWrite.show(false)

    let loads = 0
    const first = Promise.withResolvers<string>()
    const second = Promise.withResolvers<string>()
    const view = mount({
      open: false, load: async () => ({ name: `loaded-${++loads}` }),
      submit: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise),
      submitLabel: 'Save', closeOnSubmitted: false,
    })
    await view.show(true)
    expect(input().value).toBe('loaded-1')
    await click('Save')
    await view.show(false)
    await view.show(true)
    expect(input().value).toBe('loaded-2')
    await click('Save')
    first.resolve('old')
    await flush()
    expect(view.submissions).toEqual([])
    second.resolve('current')
    await flush()
    expect(view.submissions.map((s) => s.result)).toEqual(['current'])
  })
})
