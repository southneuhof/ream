import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod/v4'
import { page, userEvent } from 'vitest/browser'
import { frame, mountInput } from './harness'
import { createFrameworkQueryClient } from '../../../query/client'
import { defineForm } from '../../../forms/defineForm'
import Form from '../../core/Form.vue'

describe('TimeInput browser confirmation', () => {
  it('commits confirmed keyboard dialog time and submits', async () => {
    const submitted = vi.fn(async (value: { time: string }) => value)
    const { host, model } = mountInput(Form, {
      model: { time: '' },
      props: defineForm({ schema: z.object({ time: z.string().min(1, 'Choose a time.') }), fields: { time: { renderer: 'time' } }, submit: submitted }),
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    await frame()
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(host.textContent).toContain('Choose a time.'))

    await page.getByRole('button', { name: 'Choose time' }).click()
    const dialog = page.getByRole('dialog', { name: 'Select time' })
    await dialog.getByRole('button', { name: /keyboard/i }).click()
    await userEvent.fill(dialog.getByRole('textbox', { name: /hour/i }), '09')
    await userEvent.fill(dialog.getByRole('textbox', { name: /minute/i }), '30')
    await dialog.getByRole('button', { name: 'OK', exact: true }).click()
    await frame()
    expect(model.value.time).toBe('09:30:00')

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(submitted).toHaveBeenCalledExactlyOnceWith({ time: '09:30:00' }, expect.anything()))
  })
})
