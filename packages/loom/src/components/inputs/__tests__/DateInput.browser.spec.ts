import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import '@vuepic/vue-datepicker/dist/main.css'
import DateInput from '../DateInput.vue'
import DateRangeInput from '../DateRangeInput.vue'
import MonthInput from '../MonthInput.vue'
import { frame, mountInput } from './harness'

const dayCell = (container: ParentNode, day: string) =>
  [...container.querySelectorAll<HTMLElement>('[data-slot="date-picker-cell"]:not([data-outside-view]):not([data-disabled])')]
    .find((cell) => cell.textContent?.trim() === day)!

describe('Date picker browser interactions', () => {
  it('picks a calendar day, commits range endpoints, and handles keyboard month picker Escape', async () => {
    const validation = vi.fn()
    const date = mountInput(DateInput, {
      model: '2026-02-15',
      props: { id: 'date-control', label: 'Date', 'onValidation:error': validation },
    })
    await frame()
    await userEvent.click(date.host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!)
    await vi.waitFor(() => expect(document.querySelector('[data-slot="date-picker-calendar"]')).not.toBeNull())
    await userEvent.click(dayCell(document, '20'))
    await vi.waitFor(() => expect(date.model.value).toBe('2026-02-20'))
    await userEvent.fill(date.host.querySelector<HTMLInputElement>('#date-control')!, '2026-02-31')
    expect(validation).toHaveBeenLastCalledWith('Enter a valid date.')
    date.cleanup()

    const range = mountInput(DateRangeInput, { model: ['2026-11-10', '2026-11-12'], props: { inline: true, locale: 'en-US' } })
    await frame()
    await userEvent.click(dayCell(range.host, '15'))
    await userEvent.click(dayCell(range.host, '20'))
    await vi.waitFor(() => expect(range.model.value).toEqual(['2026-11-15', '2026-11-20']))
    range.cleanup()

    const touch = vi.fn()
    mountInput(MonthInput, { model: '2026-02-01', props: { label: 'Month', locale: 'en-US', 'onValidation:touch': touch } })
    const input = page.getByRole('textbox', { name: 'Month' })
    const dialog = page.getByRole('dialog').first()
    await input.click()
    await expect.element(dialog).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
    expect(touch).toHaveBeenCalledOnce()
  })
})
