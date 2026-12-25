import { defineComponent, h, onMounted, onUnmounted, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import Form from '../Form.vue'
import TextInput from '../../inputs/TextInput.vue'
import type { FormFieldContext } from '../../../forms/contracts'
import { type FormHandle, flush, mountCore, fieldInput, setText } from './harness'
import { defineForm } from '../../../forms/defineForm'

const mount = (props: Record<string, unknown>) => mountCore<FormHandle>(Form, props)
const submit = (view: ReturnType<typeof mountCore>) => { view.find<HTMLFormElement>('form')!.requestSubmit(); return flush() }

describe('Form session', () => {
  it('supports direct renderers, validation, disabled state, and renderer swaps without losing the draft', async () => {
    const leftUnmounted = vi.fn()
    const rightMounted = vi.fn()
    const Left = defineComponent({
      props: { modelValue: String, disabled: Boolean, error: String, id: String }, emits: ['update:modelValue'],
      setup(props, { emit }) {
        onUnmounted(leftUnmounted)
        return () => h(TextInput, { ...props, 'onUpdate:modelValue': (v) => emit('update:modelValue', String(v)) })
      },
    })
    const Right = defineComponent({ setup() { onMounted(rightMounted); return () => h(TextInput) } })
    const renderer = ref<typeof Left | typeof Right>(Left)
    const disabled = ref(false)
    const write = vi.fn(async (value: { name: string }) => value)
    const view = mount({
      schema: z.object({ name: z.string().min(2) }),
      fields: { name: () => ({ renderer: renderer.value, props: { disabled: disabled.value } }) },
      initialData: { name: '' }, submit: write,
    })
    await flush()
    await submit(view)
    expect(write).not.toHaveBeenCalled()
    expect(view.find('[aria-invalid="true"]')).not.toBeNull()
    setText(view, 'name', 'Ada')
    await submit(view)
    expect(write).toHaveBeenCalledExactlyOnceWith({ name: 'Ada' }, expect.anything())
    disabled.value = true
    await flush()
    expect(view.find<HTMLInputElement>('input')?.disabled).toBe(true)
    renderer.value = Right
    await flush()
    expect(leftUnmounted).toHaveBeenCalledOnce()
    expect(rightMounted).toHaveBeenCalledOnce()
    expect(view.exposed().draft).toEqual({ name: 'Ada' })
  })

  it('applies attempt values and visibility without mutating draft and dedupes concurrent submits', async () => {
    const waiting = Promise.withResolvers<void>()
    const onSubmitted = vi.fn()
    const write = vi.fn(async (value: object) => { await waiting.promise; return value })
    const view = mount({
      schema: z.object({ name: z.string(), secret: z.string().optional(), intent: z.enum(['pending', 'complete']) })
        .transform((v) => ({ ...v, name: v.name.toUpperCase() })),
      fields: {
        name: { renderer: 'text' },
        secret: ({ draft }: FormFieldContext<{ intent: string }>) => ({ renderer: 'text', visible: draft.intent === 'complete' }),
      },
      initialData: { name: 'Ada', secret: 'saved', intent: 'complete' }, submit: write, onSubmitted,
    })
    await flush()
    const values = { intent: 'pending', secret: 'injected' }
    const first = view.exposed().submit({ values })
    values.intent = 'complete'
    const second = view.exposed().submit({ values: { intent: 'complete' } })
    await flush()
    expect(view.exposed().draft).toEqual({ name: 'Ada', secret: 'saved', intent: 'complete' })
    expect(view.exposed().dirty).toBe(false)
    waiting.resolve()
    await Promise.all([first, second])
    expect(write).toHaveBeenCalledOnce()
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({ result: { name: 'ADA', intent: 'pending' }, values: { name: 'ADA', intent: 'pending' } })
  })

  it('reports unmatched errors, rejects null drafts, and creates per-session defaults and IDs', async () => {
    const save = vi.fn()
    const unmatched = mount({ schema: z.object({ name: z.string(), secret: z.string() }), fields: { name: { renderer: 'text' } }, initialData: { name: 'Ada' }, submit: save })
    await submit(unmatched)
    expect(unmatched.find('[role="alert"]')?.textContent).toContain('secret:')
    const nullDraft = mount({ schema: z.object({ name: z.string() }), fields: { name: { renderer: 'text' } }, modelValue: { name: null }, submit: save })
    await submit(nullDraft)
    expect(nullDraft.exposed().draft).toMatchObject({ name: null })
    expect(save).not.toHaveBeenCalled()

    const generated = vi.fn().mockReturnValueOnce('first').mockReturnValueOnce('second')
    const props = {
      schema: z.object({ text: z.string(), amount: z.number(), active: z.boolean(), generated: z.string() }),
      fields: { text: { renderer: 'text', initialValue: () => 'x' }, amount: { renderer: 'number', initialValue: () => 7 }, active: { renderer: 'switch', initialValue: () => true }, generated: { renderer: 'text', initialValue: generated } },
      initialData: { text: '', amount: 0, active: false }, submit: vi.fn(),
    }
    const bags = [{}, {}]
    const pair = mountCore(defineComponent(() => () => h('div', bags.map((bag) =>
      h(Form, props, Object.fromEntries(Object.keys(props.fields).map((k) => [`input:${k}`, ({ value }: { value: unknown }) => { Object.assign(bag, { [k]: value }) }]))),
    ))), {})
    await flush()
    expect(pair.all('form')[0]?.id).not.toBe(pair.all('form')[1]?.id)
    expect(bags).toStrictEqual([{ text: '', amount: 0, active: false, generated: 'first' }, { text: '', amount: 0, active: false, generated: 'second' }])
  })

  it('blocks invalid numeric text, survives sibling updates, clears errors when hidden, and collapses hidden sections', async () => {
    const save = vi.fn()
    const defined = defineForm({
      schema: z.object({ name: z.string(), amount: z.number().optional(), retained: z.string().default('kept') }),
      fields: { name: { renderer: 'text' }, amount: ({ context }: { context: { show: boolean } }) => ({ renderer: 'number', visible: context.show }) },
      sections: [{ title: 'Basics', fields: ['name'] }, { title: 'Amount', fields: ['amount'] }],
    })
    const view = mount({ ...defined, modelValue: { name: 'Before', amount: 12 }, context: { show: true }, submit: save })
    await vi.waitUntil(() => fieldInput(view, 'amount'), { timeout: 5000 })
    expect(view.all('fieldset:not([aria-hidden="true"]) > legend').map((n) => n.textContent)).toEqual(['Basics', 'Amount'])
    setText(view, 'amount', '12abc', 'insertFromPaste')
    await submit(view)
    expect(save).not.toHaveBeenCalled()
    expect(view.text()).toContain('Enter a valid number.')

    await view.setProps({ modelValue: { name: 'After', amount: 12 } })
    expect(fieldInput(view, 'amount').value).toBe('12abc')
    await view.setProps({ context: { show: false } })
    expect(view.all('fieldset:not([aria-hidden="true"]) > legend').map((n) => n.textContent)).toEqual(['Basics'])
    await submit(view)
    expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'After', retained: 'kept' }, expect.anything())

    await view.setProps({ context: { show: true }, modelValue: { name: 'After', amount: 20 } })
    await vi.waitUntil(() => fieldInput(view, 'amount'), { timeout: 5000 })
    await submit(view)
    expect(save).toHaveBeenLastCalledWith({ name: 'After', amount: 20, retained: 'kept' }, expect.anything())
  })

  it('parses once, aborts stale async validation on edit, disables controls during submit, and ignores late record settlements', async () => {
    const valGate = Promise.withResolvers<void>()
    const subGate = Promise.withResolvers<void>()
    const transform = vi.fn((v: string) => v.trim().toUpperCase())
    const validate = vi.fn(() => valGate.promise)
    const save = vi.fn(() => subGate.promise)
    const view = mount({
      schema: z.object({ name: z.string().transform(transform) }),
      fields: { name: { renderer: 'text' } }, initialData: { name: 'Ada' }, validators: [{ validate }], submit: save,
    })
    await flush()
    await submit(view)
    expect(transform).toHaveBeenCalledOnce()
    setText(view, 'name', 'Grace')
    await flush()
    valGate.resolve()
    await flush()
    expect(validate.mock.calls[0]?.[0].signal.aborted).toBe(true)
    expect(save).not.toHaveBeenCalled()

    validate.mockResolvedValueOnce(undefined)
    await submit(view)
    expect(view.find<HTMLInputElement>('input')?.disabled).toBe(true)
    subGate.resolve()
    await flush()
    expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'GRACE' }, expect.anything())

    const first = Promise.withResolvers<string>()
    const second = Promise.withResolvers<string>()
    const onSubmitted = vi.fn()
    const onError = vi.fn()
    const session = mount({
      schema: z.object({ name: z.string() }), fields: { name: { renderer: 'text' } },
      id: 'first', initialData: { name: 'first' },
      submit: vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise), onSubmitted, onError,
    })
    await submit(session)
    await session.setProps({ id: 'second', initialData: { name: 'second' } })
    await submit(session)
    first.reject(Object.assign(new Error('old'), { postWrite: true }))
    await flush()
    expect(onError).not.toHaveBeenCalled()
    second.resolve('current')
    await flush()
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({ result: 'current', values: { name: 'second' } })
    expect(session.exposed().postWriteError).toBeUndefined()
  })
})
