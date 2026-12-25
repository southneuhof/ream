import { describe, expect, it } from 'vitest'
import NumberInput from '../NumberInput.vue'
import { mountInput } from './harness'

describe('NumberInput', () => {
  it('forwards min/max/step limits, parses locale decimal input, and prefers explicit prefix over currency symbol', async () => {
    const view = mountInput(NumberInput, { model: 42.5, props: { min: 0, max: '100', step: 0.5, locale: 'de-DE' } })
    const input = view.host.querySelector('input')!
    expect([input.min, input.max, input.step]).toEqual(['0', '100', '0.5'])
    view.setProps({ min: undefined, max: undefined, step: undefined })
    await view.flush()
    expect([input.min, input.max, input.step]).toEqual(['', '', ''])

    input.dispatchEvent(new FocusEvent('focus'))
    await view.flush()
    expect(input.value).toBe('42,5')
    const comma = new InputEvent('beforeinput', { inputType: 'insertText', data: ',', bubbles: true, cancelable: true })
    expect(input.dispatchEvent(comma)).toBe(true)
    input.value = '12,34'
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
    await view.flush()
    expect(view.model.value).toBe(12.34)

    const prefixed = mountInput(NumberInput, {
      model: 42.5,
      props: { label: 'Unit cost', currency: 'USD', prefix: 'USD ', locale: 'en-US' },
    })
    const root = prefixed.host.firstElementChild as HTMLElement
    expect(root.hasAttribute('prefix')).toBe(false)
    expect(root.textContent).toContain('USD')
    expect(root.textContent).not.toContain('$')
  })
})
