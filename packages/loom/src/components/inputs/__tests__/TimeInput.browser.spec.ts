import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { z } from 'zod/v4'
import { page, userEvent } from 'vitest/browser'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import { defineForm } from '../../../forms/defineForm'
import Form from '../../core/Form.vue'

const apps: App[] = []

async function frame(times = 4) {
  for (let attempt = 0; attempt < times; attempt += 1) {
    await Promise.resolve()
    await nextTick()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    await nextTick()
  }
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('TimeInput form confirmation', () => {
  it('validates the confirmed time without reopening the picker', async () => {
    const submitted = vi.fn(async (value: { time: string }) => value)
    const model = ref({ time: '' })
    const updates: Array<{ time: string }> = []
    const definition = defineForm({
      schema: z.object({ time: z.string().min(1, 'Choose a time.') }),
      fields: { time: { renderer: 'time' } },
      submit: submitted,
    })
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp(defineComponent({
      setup: () => () => h(Form, {
        ...definition,
        modelValue: model.value,
        'onUpdate:modelValue': (value: { time: string }) => {
          model.value = value
          updates.push(value)
        },
      }),
    }))
    app.use(FrameworkPlugin, { queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }) })
    app.mount(host)
    apps.push(app)
    await frame()

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(host.textContent).toContain('Choose a time.'))

    const trigger = page.getByRole('button', {name: 'Choose time'})
    await trigger.click()
    const dialog = page.getByRole('dialog', {name: 'Select time'})
    const updateCount = updates.length

    await dialog.getByRole('button', {name: /keyboard/i}).click()
    await userEvent.fill(dialog.getByRole('textbox', {name: /hour/i}), '09')
    await userEvent.fill(dialog.getByRole('textbox', {name: /minute/i}), '30')
    expect(model.value.time).toBe('')
    expect(updates).toHaveLength(updateCount)

    await dialog.getByRole('button', {name: 'OK', exact: true}).click()
    await frame()

    const confirmed = updates.at(-1)?.time
    expect(confirmed).toBe('09:30:00')
    expect([...host.querySelectorAll('p')].some((message) => message.textContent?.trim() === 'Choose a time.')).toBe(false)

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(submitted).toHaveBeenCalledOnce())
    expect(submitted.mock.calls[0]?.[0]).toEqual({ time: confirmed })
  })
})
