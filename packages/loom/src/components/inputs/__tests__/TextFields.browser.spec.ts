import '@southneuhof/loom-m3-core/styles/core.css'
import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import DateInput from '../DateInput.vue'
import DateRangeInput from '../DateRangeInput.vue'
import NumberInput from '../NumberInput.vue'
import PasswordInput from '../PasswordInput.vue'
import TextInput from '../TextInput.vue'
import TextareaInput from '../TextareaInput.vue'
import TimeInput from '../TimeInput.vue'
import { mountInput } from './harness'

describe('Carta text fields', () => {
  it.each([
    { component: TextInput, model: '', kind: 'text-field' },
    { component: PasswordInput, model: '', kind: 'text-field' },
    { component: NumberInput, model: 42, kind: 'text-field' },
    { component: TextareaInput, model: '', kind: 'textarea' },
    { component: TimeInput, model: '09:00:00', kind: 'text-field' },
    { component: DateInput, model: '2026-12-22', kind: 'text-field' },
    { component: DateRangeInput, model: ['2026-12-22', '2026-12-23'], kind: 'text-field' },
  ])('integrates labels, supporting text and errors in the $kind control', async ({ component, model, kind }) => {
    const { host, setProps, flush } = mountInput(component, {
      model,
      props: { label: 'Field', required: true, helperMessage: 'Enter a value.', 'aria-describedby': 'caller-description' },
    })
    const description = document.createElement('p')
    description.id = 'caller-description'
    description.textContent = 'Additional instructions.'
    host.append(description)
    const field = host.querySelector<HTMLElement>(`[data-slot="${kind}"]`)!
    const container = field.querySelector<HTMLElement>(`[data-slot="${kind}-container"]`)!
    const control = container.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!
    const label = control.labels?.[0]!
    expect(field.dataset.variant).toBe('outlined')
    expect(control.labels).toHaveLength(1)
    expect(container.contains(label)).toBe(true)
    expect(label.textContent).toBe('Field*')
    expect(control.required).toBe(true)
    const supporting = field.querySelector<HTMLElement>(`[data-slot="${kind}-supporting"]`)!
    expect(supporting.textContent).toBe('Enter a value.')
    expect(control.getAttribute('aria-describedby')?.split(' ')).toEqual(['caller-description', supporting.id])

    setProps({ error: 'Value is invalid.' })
    await flush()
    const alert = field.querySelector<HTMLElement>('[role="alert"]')!
    expect(alert.textContent).toBe('Value is invalid.')
    expect(host.textContent).not.toContain('Enter a value.')
    expect(control.getAttribute('aria-invalid')).toBe('true')
    expect(control.getAttribute('aria-describedby')?.split(' ')).toEqual(['caller-description', alert.id])

    setProps({ error: undefined })
    await flush()
    expect(field.querySelector('[role="alert"]')).toBeNull()
    expect(supporting.textContent).toBe('Enter a value.')
    expect(control.getAttribute('aria-invalid')).toBeNull()

    setProps({ variant: 'filled' })
    await flush()
    expect(field.dataset.variant).toBe('filled')
  })

  it('retains a custom label slot and caller-provided accessible name', () => {
    const { host } = mountInput(TextInput, {
      model: '',
      props: { label: 'Field', required: true, 'aria-label': 'Accessible name' },
      slots: { label: () => h('strong', 'Custom label') },
    })
    const control = host.querySelector<HTMLInputElement>('input')!
    expect(control.labels).toHaveLength(1)
    expect(control.labels?.[0]?.textContent).toBe('Custom label')
    expect(control.labels?.[0]?.querySelector('strong')).not.toBeNull()
    expect(control.getAttribute('aria-label')).toBe('Accessible name')
  })
})
