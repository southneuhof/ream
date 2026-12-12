import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import SelectInput from '../SelectInput.vue'
import type { SelectModelValue } from '../selectInput.types'
import { mountInput } from './harness'

const apps: App[] = []

beforeAll(() => {
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: () => {} })
})

afterAll(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

async function mountMultiSelect() {
  const model = ref<SelectModelValue>([])
  const onSelect = vi.fn()
  const touch = vi.fn()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(defineComponent({
    setup: () => () => h(SelectInput, {
      data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
      modelValue: model.value,
      multi: true,
      onSelect,
      'onValidation:touch': touch,
      'onUpdate:modelValue': (value: SelectModelValue | undefined) => { model.value = value ?? null },
    }),
  }))
  app.use(FrameworkPlugin)
  app.mount(host)
  apps.push(app)
  await nextTick()
  return { host, model, onSelect, touch }
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('SelectInput multi value contract', () => {
  it('emits selected records and clears to an empty record array', async () => {
    const view = await mountMultiSelect()
    expect(view.host.querySelector('button[aria-label="Clear selection"]')).toBeNull()
    const trigger = view.host.querySelector<HTMLInputElement>('input[role="combobox"]')!
    trigger.click()
    await nextTick()

    const option = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((element) => element.textContent?.trim() === 'Two')
    expect(option).toBeDefined()
    option?.click()
    await nextTick()
    expect(view.model.value).toEqual([{ id: 'two', name: 'Two' }])
    expect(view.onSelect).toHaveBeenNthCalledWith(1, [{ id: 'two', name: 'Two' }])

    const clear = view.host.querySelector('button[aria-label="Clear selection"]') as HTMLButtonElement
    clear.click()
    await nextTick()
    expect(view.model.value).toEqual([])
    expect(view.onSelect).toHaveBeenNthCalledWith(2, [])
    expect(view.touch).toHaveBeenCalledTimes(2)
    expect(view.host.querySelector('button[aria-label="Clear selection"]')).toBeNull()
  })
})

describe('SelectInput single value contract', () => {
  it('clears to the placeholder without restoring the default or submitting the form', async () => {
    const model = ref<SelectModelValue>('one')
    const submitted = vi.fn()
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h('form', {
        onSubmit: (event: Event) => {
          event.preventDefault()
          submitted()
        },
      }, [
        h(SelectInput, {
          data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
          modelValue: model.value,
          searchable: false,
          defaultToFirst: true,
          placeholder: 'Choose an item',
          'aria-label': 'Item',
          'onUpdate:modelValue': (value: SelectModelValue | undefined) => { model.value = value ?? null },
        }),
      ]),
    }))
    app.use(FrameworkPlugin)
    app.mount(host)
    apps.push(app)
    await nextTick()

    expect(host.querySelector('button[role="combobox"]')?.getAttribute('aria-label')).toBe('Item')
    const clear = host.querySelector('button[aria-label="Clear selection"]') as HTMLButtonElement
    expect(clear).not.toBeNull()
    expect(clear.type).toBe('button')
    clear.click()
    await nextTick()

    expect(model.value).toBeNull()
    expect(host.querySelector('button[role="combobox"]')?.textContent?.trim()).toBe('Choose an item')
    expect(submitted).not.toHaveBeenCalled()
    expect(host.querySelector('button[aria-label="Clear selection"]')).toBeNull()
  })

  it.each([true, false])('recovers from a load error via retry with searchable set to %s', async (searchable) => {
    let attempt = 0
    const load = vi.fn(async () => {
      attempt += 1
      if (attempt === 1) throw new Error('Zone load failed.')
      return { data: [{ id: 'z1', name: 'North Region' }] }
    })
    const mounted = mountInput<string | null>(SelectInput, {
      model: null,
      props: { load, namespace: 'select-retry-test', searchable },
      queryClient: createFrameworkQueryClient({ retry: 0 }),
    })
    try {
      await mounted.flush()
      document.body.append(mounted.host)
      const trigger = mounted.host.querySelector<HTMLElement>('[role="combobox"]')!
      if (searchable) trigger.click()
      else trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
      await mounted.flush()

      await vi.waitFor(() => {
        const alert = document.body.querySelector('[role="alert"]')
        expect(alert?.textContent).toContain('Zone load failed.')
      })
      const retry = document.body.querySelector('[role="alert"] button') as HTMLButtonElement
      expect(retry.textContent?.trim()).toBe('Retry')

      retry.click()
      await vi.waitFor(() => {
        expect(document.querySelector('[role="option"]')?.textContent).toContain('North Region')
      })
      expect(load).toHaveBeenCalledTimes(2)
    } finally {
      mounted.cleanup()
    }
  })
})
