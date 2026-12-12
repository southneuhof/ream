import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { FrameworkPlugin } from '../../../adapters/plugin'
import SearchBox from '../SearchBox.vue'
import SelectInput from '../SelectInput.vue'
import type { SelectModelValue } from '../selectInput.types'
import '../../../test/tailwind.browser.css'

const apps: App[] = []

afterEach(() => {
  vi.useRealTimers()
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

it('sets the search input name with either label spelling', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({
    render: () => [
      h(SearchBox, { 'aria-label': 'Search by name' }),
      h(SearchBox, { ariaLabel: 'Search by code' }),
    ],
  })
  app.mount(host)
  apps.push(app)

  await expect.element(page.getByRole('searchbox', { name: 'Search by name' })).toBeVisible()
  await expect.element(page.getByRole('searchbox', { name: 'Search by code' })).toBeVisible()
})

it('clears the search model immediately and cancels a pending update', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const host = document.createElement('div')
  document.body.append(host)
  const query = ref('Original')
  const app = createApp({
    render: () => h(SearchBox, {
      modelValue: query.value,
      'onUpdate:modelValue': (value: string) => { query.value = value },
    }),
  })
  app.mount(host)
  apps.push(app)

  const input = host.querySelector('input')
  if (!input) throw new Error('The search input is missing.')
  input.value = 'Updated'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  vi.advanceTimersByTime(299)
  expect(query.value).toBe('Original')
  vi.advanceTimersByTime(1)
  await nextTick()
  expect(query.value).toBe('Updated')

  input.value = 'Pending'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  const clear = host.querySelector('button')
  if (!clear) throw new Error('The clear button is missing.')
  clear.click()
  expect(query.value).toBe('')
  vi.advanceTimersByTime(300)
  expect(query.value).toBe('')
})

function mountSelect(props: { searchable: boolean; multi: boolean; modelValue: SelectModelValue }) {
  const host = document.createElement('div')
  host.style.cssText = 'position: absolute; left: 100px; top: 120px; width: 300px;'
  document.body.append(host)

  const model = ref(props.modelValue)
  const touch = vi.fn()
  const submitted = vi.fn()
  const app = createApp(defineComponent({
    setup: () => () => h('form', {
      onSubmit: (event: SubmitEvent) => {
        event.preventDefault()
        submitted()
      },
    }, [
      h('p', { id: 'item-hint' }, 'Choose an available item.'),
      h(SelectInput, {
        ...props,
        id: 'item-choice',
        'aria-label': 'Item',
        ...(props.searchable ? { 'aria-describedby': 'item-hint' } : { ariaDescribedby: 'item-hint' }),
        data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
        modelValue: model.value,
        'onUpdate:modelValue': (value: SelectModelValue | undefined) => { model.value = value ?? null },
        'onValidation:touch': touch,
      }),
    ]),
  }))
  app.use(FrameworkPlugin)
  app.mount(host)
  apps.push(app)
  return { model, touch, submitted }
}

describe('SelectInput browser behavior', () => {
  it('filters by label, commits the selected item, and reopens the aligned list', async () => {
    const { model, touch, submitted } = mountSelect({ searchable: true, multi: false, modelValue: null })
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    const one = list.getByRole('option', { name: 'One' })
    const two = list.getByRole('option', { name: 'Two' })

    await expect.element(input).toHaveAttribute('id', 'item-choice')
    await expect.element(input).toHaveAccessibleDescription('Choose an available item.')
    await input.fill('no match')
    await expect.element(list.getByText('No options available.')).toBeVisible()
    await userEvent.keyboard('{Enter}')
    expect(submitted).not.toHaveBeenCalled()

    await input.fill('two')
    await expect.element(two).toBeVisible()
    await expect.element(one).not.toBeInTheDocument()

    await input.clear()
    await expect.element(one).toBeVisible()
    expect(touch).not.toHaveBeenCalled()
    await two.click()
    await expect.element(list).not.toBeInTheDocument()
    await expect.element(input).toHaveValue('Two')
    expect(model.value).toBe('two')
    expect(touch).toHaveBeenCalledOnce()

    await page.getByRole('button', { name: 'Show options' }).click()
    await expect.element(two).toHaveAttribute('aria-selected', 'true')
    await expect.element(one).toBeVisible()
    const field = input.element().closest('[data-slot="combobox-anchor"]')!.getBoundingClientRect()
    await vi.waitFor(() => {
      const menu = list.element().getBoundingClientRect()
      expect(Math.abs(menu.left - field.left)).toBeLessThan(2)
      expect(menu.top).toBeGreaterThan(field.bottom)
    })

    await two.click()
    await expect.element(list).not.toBeInTheDocument()
    expect(model.value).toBe('two')
    expect(touch).toHaveBeenCalledTimes(2)

    await page.getByRole('button', { name: 'Clear selection' }).click()
    await expect.element(input).toHaveValue('')
    expect(model.value).toBeNull()
    expect(submitted).not.toHaveBeenCalled()
  })

  it('uses Select for non-searchable multi fields and restores focus on Escape', async () => {
    const { model, touch } = mountSelect({ searchable: false, multi: true, modelValue: [] })
    const trigger = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    await expect.element(trigger).toHaveAttribute('data-slot', 'select-trigger')
    await expect.element(trigger).toHaveAccessibleDescription('Choose an available item.')

    await trigger.click()
    await expect.element(list).toHaveAttribute('data-slot', 'select-content')
    expect(touch).not.toHaveBeenCalled()
    await list.getByRole('option', { name: 'One' }).click()
    await list.getByRole('option', { name: 'Two' }).click()
    expect(model.value).toEqual([{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }])

    await userEvent.keyboard('{Escape}')
    await expect.element(list).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
    await expect.element(trigger).toHaveTextContent('One, Two')
    expect(touch).toHaveBeenCalledTimes(2)
  })
})
