import { h, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { createFrameworkQueryClient } from '../../../query/client'
import SelectInput from '../SelectInput.vue'
import { mountCore } from '../../core/__tests__/harness'
import { mountInput } from './harness'

describe('SelectInput', () => {
  it('handles multi select and clear, single clear with defaultToFirst without form submit, and remote retry', async () => {
    const onSelect = vi.fn()
    const touch = vi.fn()
    const multi = mountInput(SelectInput, {
      model: [],
      props: { data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }], multi: true, onSelect, 'onValidation:touch': touch },
    })
    await nextTick()
    multi.host.querySelector<HTMLInputElement>('input[role="combobox"]')!.click()
    await nextTick()
    ;[...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.trim() === 'Two')!.click()
    await nextTick()
    expect(multi.model.value).toEqual([{ id: 'two', name: 'Two' }])
    multi.host.querySelector<HTMLButtonElement>('button[aria-label="Clear selection"]')!.click()
    await nextTick()
    expect(multi.model.value).toEqual([])
    expect(onSelect).toHaveBeenCalledTimes(2)
    expect(touch).toHaveBeenCalledTimes(2)
    multi.cleanup()

    const model = ref<SelectModelValue>('one')
    const submitted = vi.fn()
    const single = mountCore({
      render: () => h('form', { onSubmit: (e: Event) => { e.preventDefault(); submitted() } }, [
        h(SelectInput, {
          data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }], modelValue: model.value,
          searchable: false, defaultToFirst: true, placeholder: 'Choose', 'aria-label': 'Item',
          'onUpdate:modelValue': (v: SelectModelValue | undefined) => { model.value = v ?? null },
        }),
      ]),
    }, {})
    await nextTick()
    single.host.querySelector<HTMLButtonElement>('button[aria-label="Clear selection"]')!.click()
    await nextTick()
    expect(model.value).toBeNull()
    const input = single.host.querySelector<HTMLInputElement>('input[role="combobox"]')!
    expect(input.value).toBe('')
    expect(input.placeholder).toBe('Choose')
    expect(submitted).not.toHaveBeenCalled()
    single.unmount()

    for (const searchable of [true, false]) {
      let attempt = 0
      const load = vi.fn(async () => { if (++attempt === 1) throw new Error('Zone load failed.'); return { data: [{ id: 'z1', name: 'North' }] } })
      const remote = mountInput<string | null>(SelectInput, {
        model: null, props: { load, namespace: `select-retry-${searchable}`, searchable },
        queryClient: createFrameworkQueryClient({ retry: 0 }),
      })
      await remote.flush()
      const trigger = remote.host.querySelector<HTMLElement>('[role="combobox"]')!
      if (searchable) trigger.click()
      else trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
      await remote.flush()
      await vi.waitFor(() => expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('Zone load failed.'))
      document.body.querySelector<HTMLButtonElement>('[role="alert"] button')!.click()
      await vi.waitFor(() => expect(document.querySelector('[role="option"]')?.textContent).toContain('North'))
      expect(load).toHaveBeenCalledTimes(2)
      remote.cleanup()
    }
  })
})
