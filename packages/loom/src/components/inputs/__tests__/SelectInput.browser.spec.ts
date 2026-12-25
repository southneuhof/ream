import { h, ref } from 'vue'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { mountCore } from '../../core/__tests__/harness'
import CheckboxInput from '../CheckboxInput.vue'
import ColorInput from '../ColorInput.vue'
import IconSelectInput from '../IconSelectInput.vue'
import SelectInput from '../SelectInput.vue'
import SwitchInput from '../SwitchInput.vue'
import TagInput from '../TagInput.vue'
import '../../../test/tailwind.browser.css'

type SelectValue = string | Record<string, unknown> | Record<string, unknown>[] | null

function mountSelect(searchable: boolean, multi: boolean, initial: SelectValue, props: Partial<InstanceType<typeof SelectInput>['$props']> = {}) {
  const warn = vi.spyOn(console, 'warn')
  onTestFinished(() => {
    const warnings = warn.mock.calls.filter(([message]) => typeof message === 'string' && message.startsWith('[Vue warn]'))
    warn.mockRestore()
    expect(warnings).toEqual([])
  })
  const model = ref(initial)
  const submitted = vi.fn()
  const { host } = mountCore({
    render: () => h('form', { onSubmit: (e: SubmitEvent) => { e.preventDefault(); submitted() } }, [
      h(SelectInput, {
        searchable, multi, label: 'Item', ...props,
        data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
        modelValue: model.value,
        'onUpdate:modelValue': (v: SelectValue | undefined) => { model.value = v ?? null },
      }),
      h('button', { type: 'submit' }, 'Save'),
      h('p', { id: 'extra-description' }, 'Choose an inventory item.'),
    ]),
  }, {})
  host.style.cssText = 'position: absolute; left: 100px; top: 120px; width: 300px;'
  return { host, model, submitted }
}

function resolveToken(host: HTMLElement, property: 'color' | 'boxShadow', token: string) {
  const probe = document.createElement('span')
  probe.style[property] = `var(--md-sys-${token})`
  host.append(probe)
  const value = getComputedStyle(probe)[property]
  probe.remove()
  return value
}

describe('SelectInput browser behavior', () => {
  it('filters and selects by keyboard and pointer without submitting its form', async () => {
    const { model, submitted } = mountSelect(true, false, null)
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    const trigger = page.getByRole('button', { name: 'Show options' })
    await input.fill('no match')
    await expect.element(list.getByRole('option', { name: 'One' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    expect(submitted).not.toHaveBeenCalled()

    await input.fill('two')
    await expect.element(list.getByRole('option', { name: 'Two' })).toBeVisible()
    await expect.element(list.getByRole('option', { name: 'One' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    await expect.element(input).toHaveValue('Two')
    expect(model.value).toBe('two')

    await trigger.click()
    await list.getByRole('option', { name: 'One' }).click()
    expect(model.value).toBe('one')
    await page.getByRole('button', { name: 'Clear selection' }).click()
    expect(model.value).toBeNull()
    await expect.element(input).toHaveValue('')
    await expect.element(trigger).toBeVisible()
    expect(submitted).not.toHaveBeenCalled()
    await page.getByRole('button', { name: 'Save' }).click()
    expect(submitted).toHaveBeenCalledOnce()
  })

  it('opens and closes the read-only field by label, input, and keyboard', async () => {
    const { host, model, submitted } = mountSelect(false, false, null)
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    const trigger = page.getByRole('button', { name: 'Show options' })
    const field = input.element().closest('[data-slot="text-field-container"]')!
    const arrow = trigger.element().querySelector('[data-slot="combobox-trigger-icon"]')!
    expect(arrow.querySelector('path')?.getAttribute('d')).toBe('M480-360 280-560h400L480-360Z')

    await userEvent.tab()
    await expect.element(input).toHaveFocus()
    await vi.waitFor(() => {
      const style = getComputedStyle(field)
      expect(style.outlineWidth).toBe('3px')
      expect(style.outlineOffset).toBe('-3px')
      expect(style.outlineColor).toBe(resolveToken(host, 'color', 'color-primary'))
    })
    await userEvent.keyboard('{Enter}')
    await expect.element(list).toBeVisible()
    expect(submitted).not.toHaveBeenCalled()
    expect(model.value).toBeNull()
    expect(input.element().getAttribute('aria-controls')).toBe(list.element().id)
    await userEvent.keyboard('{ArrowDown}')
    const highlighted = list.getByRole('option', { name: 'One' })
    await vi.waitFor(() => {
      expect(input.element().getAttribute('aria-activedescendant')).toBe(highlighted.element().id)
      expect(getComputedStyle(field).outlineStyle).toBe('none')
      expect(getComputedStyle(arrow).rotate).toBe('180deg')
    })
    await userEvent.keyboard('{Enter}')
    await expect.element(input).toHaveValue('One')
    expect(model.value).toBe('one')
    expect(submitted).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(getComputedStyle(arrow).rotate).toBe('0deg'))

    await userEvent.keyboard('x')
    await expect.element(input).toHaveValue('One')
    await userEvent.keyboard(' ')
    await expect.element(list).toBeVisible()
    await userEvent.keyboard(' ')
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    const container = page.elementLocator(field)
    await container.click({ position: { x: 22, y: 26 } })
    await expect.element(list).toBeVisible()
    await container.click({ position: { x: 22, y: 16 } })
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    await input.click()
    await expect.element(list).toBeVisible()
    await input.click()
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    await input.click()
    await list.getByRole('option', { name: 'Two' }).click()
    await expect.element(input).toHaveValue('Two')
    await trigger.click()
    await expect.element(list).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    await expect.element(input).toHaveFocus()
  })

  it.each([true, false])('keeps multi-select open while toggling options (searchable %s)', async (searchable) => {
    const { model } = mountSelect(searchable, true, [])
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    await input.click()
    const one = list.getByRole('option', { name: 'One' })
    const two = list.getByRole('option', { name: 'Two' })
    await one.click()
    await two.click()
    await expect.element(one).toHaveAttribute('aria-selected', 'true')
    await expect.element(two).toHaveAttribute('aria-selected', 'true')
    expect(model.value).toEqual([{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }])
    if (searchable) await expect.element(input).toHaveAttribute('placeholder', 'One, Two')
    else await expect.element(input).toHaveValue('One, Two')

    await one.click()
    await expect.element(one).toHaveAttribute('aria-selected', 'false')
    expect(model.value).toEqual([{ id: 'two', name: 'Two' }])
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await expect.element(input).toHaveValue('')
    expect(model.value).toEqual([])
    await userEvent.keyboard('{Escape}')
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
  })

  it.each([
    { searchable: true, variant: 'filled', message: 'Pick an item.', invalid: false },
    { searchable: false, variant: 'outlined', message: 'Pick an item.', invalid: false },
    { searchable: false, variant: 'filled', message: 'Item is required.', invalid: true },
    { searchable: true, variant: 'outlined', message: 'Item is required.', invalid: true },
  ] as const)('sets $variant field styling and anchors the menu above its $message message', async ({ searchable, variant, message, invalid }) => {
    const { host } = mountSelect(searchable, false, 'two', {
      variant, clearable: false, ...(invalid ? { error: message } : { helperMessage: message }), 'aria-describedby': 'extra-description',
    })
    const input = page.getByRole('combobox', { name: 'Item' })
    const container = host.querySelector<HTMLElement>('[data-slot="text-field-container"]')!
    const label = container.querySelector('[data-slot="text-field-label"]')!
    const messageNode = page.getByText(message).element()
    const arrow = page.getByRole('button', { name: 'Show options' }).element().querySelector('svg')!

    expect(getComputedStyle(container).borderRadius).toBe('16px')
    if (variant === 'filled') {
      expect(getComputedStyle(container).backgroundColor).toBe(resolveToken(host, 'color', invalid ? 'color-error-container' : 'color-surface-container'))
      expect(getComputedStyle(container).borderBottomWidth).toBe('0px')
      expect(container.querySelector('[data-slot$="-indicator"]')).toBeNull()
    }
    expect(getComputedStyle(arrow).color).toBe(resolveToken(host, 'color', invalid ? 'color-error' : 'color-on-surface-variant'))
    for (const text of [label, messageNode]) {
      expect(getComputedStyle(text).fontSize).toBe('11px')
      expect(getComputedStyle(text).fontWeight).toBe('500')
    }
    if (invalid) {
      await expect.element(page.getByRole('alert')).toHaveTextContent(message)
      await expect.element(input).toHaveAttribute('aria-invalid', 'true')
    }
    await expect.element(input).toHaveAttribute('aria-describedby', `extra-description ${messageNode.id}`)

    const bounds = container.getBoundingClientRect()
    await input.click()
    const list = page.getByRole('listbox')
    const selected = list.getByRole('option', { name: 'Two', selected: true })
    await expect.element(selected).toBeVisible()
    const item = selected.element()
    const indicator = item.querySelector('[data-slot="combobox-item-indicator"]')
    expect(indicator?.nextElementSibling).toBe(item.querySelector('[data-slot="combobox-item-text"]'))
    expect(getComputedStyle(item).fontSize).toBe('14px')
    expect(getComputedStyle(item).fontWeight).toBe('500')
    expect(getComputedStyle(item).borderRadius).toBe('12px')
    expect(getComputedStyle(item).backgroundColor).toBe(resolveToken(host, 'color', 'color-tertiary-container'))

    const popup = list.element()
    expect(getComputedStyle(popup, '::before').boxShadow).toBe(resolveToken(host, 'boxShadow', 'elevation-level-3'))
    expect(getComputedStyle(popup.querySelector('[data-menu-surface]')!).padding).toBe('2px 4px')
    await vi.waitFor(() => {
      const menu = popup.getBoundingClientRect()
      expect(menu.left).toBeCloseTo(bounds.left, 1)
      expect(menu.width).toBeCloseTo(bounds.width, 1)
      expect(menu.top).toBeCloseTo(bounds.bottom + 4, 1)
      const supporting = messageNode.getBoundingClientRect()
      expect(popup.contains(document.elementFromPoint(supporting.left + 1, supporting.bottom - 1))).toBe(true)
    })
    await userEvent.tab()
    await expect.element(page.getByRole('button', { name: 'Save' })).toHaveFocus()
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
  })

  it.each([true, false])('keeps a disabled populated field out of the tab order (searchable %s)', async (searchable) => {
    mountSelect(searchable, false, 'two', { disabled: true, variant: 'filled' })
    const input = page.getByRole('combobox', { name: 'Item' })
    const trigger = page.getByRole('button', { name: 'Show options' })
    await expect.element(input).toBeDisabled()
    await expect.element(trigger).toBeDisabled()
    await expect.element(input).toHaveValue('Two')
    await expect.element(page.getByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
    expect(getComputedStyle(trigger.element()).opacity).toBe('1')
    await userEvent.tab()
    await expect.element(page.getByRole('button', { name: 'Save' })).toHaveFocus()
  })

  it('integrates M3 labels and errors across SelectInput, SwitchInput, CheckboxInput, TagInput, ColorInput, and IconSelectInput', async () => {
    const { host } = mountCore({
      render: () => h('div', { class: 'flex flex-col gap-4' }, [
        h(SelectInput, {
          searchable: true, label: 'Category', helperMessage: 'Pick one.', error: 'Category is required.',
          data: [{ id: 'a', name: 'Alpha' }], modelValue: null,
        }),
        h(SelectInput, {
          searchable: false, label: 'Priority', helperMessage: 'Pick priority.',
          data: [{ id: 'p1', name: 'High' }], modelValue: 'p1',
        }),
        h(SwitchInput, { label: 'Active', description: 'Enable access.', modelValue: true }),
        h(CheckboxInput, { label: 'Accept terms', modelValue: false }),
        h(TagInput, { label: 'Tags', helperMessage: 'Comma separated.', modelValue: ['urgent'] }),
        h(ColorInput, { label: 'Accent', modelValue: '#336699FF' }),
        h(IconSelectInput, { label: 'Icon', modelValue: 'ri-home-line' }),
      ]),
    }, {})

    await expect.element(page.getByRole('combobox', { name: 'Category' })).toHaveAccessibleDescription('Category is required.')
    await expect.element(page.getByRole('combobox', { name: 'Priority' })).toHaveAccessibleDescription('Pick priority.')

    const switchField = host.querySelector<HTMLElement>('[data-slot="switch-field"]')!
    expect(switchField.querySelector('[data-slot="switch-label"]')?.textContent).toContain('Active')
    expect(switchField.querySelector('[data-slot="switch-label"]')?.textContent).toContain('Enable access.')

    const checkboxField = host.querySelector<HTMLElement>('[data-slot="checkbox-field"]')!
    expect(checkboxField.querySelector('[data-slot="checkbox-label"]')?.textContent).toContain('Accept terms')

    const textLabels = [...host.querySelectorAll<HTMLElement>('[data-slot="text-field-label"]')].map((el) => el.textContent)
    expect(textLabels).toEqual(['Category', 'Priority', 'Tags', 'Accent', 'Icon'])
  })
})
