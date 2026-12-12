import { describe, expect, it } from 'vitest'
import NumberInput from '../NumberInput.vue'
import { mountInput } from './harness'

describe('NumberInput', () => {
  it('forwards number limits and removes them when they are unset', async () => {
    const view = mountInput(NumberInput, { model: 42.5, props: { min: 0, max: '100', step: 0.5 } })
    try {
      const input = view.host.querySelector('input')!
      expect([input.min, input.max, input.step]).toEqual(['0', '100', '0.5'])

      view.setProps({ min: undefined, max: undefined, step: undefined })
      await view.flush()
      expect([input.min, input.max, input.step]).toEqual(['', '', ''])
    } finally {
      view.cleanup()
    }
  })

  it('accepts a typed decimal separator and edits the value in the configured locale', async () => {
    const view = mountInput(NumberInput, { model: 42.5, props: { locale: 'de-DE' } })
    try {
      const input = view.host.querySelector('input')!
      input.dispatchEvent(new FocusEvent('focus'))
      await view.flush()
      expect(input.value).toBe('42,5')

      const comma = new InputEvent('beforeinput', { inputType: 'insertText', data: ',', bubbles: true, cancelable: true })
      expect(input.dispatchEvent(comma)).toBe(true)
      input.value = '12,34'
      input.dispatchEvent(new InputEvent('input', { bubbles: true }))
      await view.flush()
      expect(view.model.value).toBe(12.34)
    } finally {
      view.cleanup()
    }
  })

  it('shows an explicit prefix with the number instead of the currency symbol', () => {
    const mounted = mountInput(NumberInput, {
      model: 42.5,
      props: {
        label: 'Unit cost',
        currency: 'USD',
        prefix: 'USD ',
        locale: 'en-US',
      },
    })

    try {
      const root = mounted.host.firstElementChild as HTMLElement
      const input = mounted.host.querySelector('input') as HTMLInputElement
      expect(root.hasAttribute('prefix')).toBe(false)
      expect(root.hasAttribute('currency')).toBe(false)
      expect(input.value).toBe('42.5')
      expect(root.textContent).toContain('USD')
      expect(root.textContent).not.toContain('$')
    } finally {
      mounted.cleanup()
    }
  })
})
