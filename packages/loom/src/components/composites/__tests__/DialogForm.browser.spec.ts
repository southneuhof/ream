import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { z } from 'zod/v4'
import { mountCore } from '../../core/__tests__/harness'
import { frame } from '../../inputs/__tests__/harness'
import { defineForm } from '../../../forms/defineForm'
import DialogForm from '../DialogForm.vue'
import '@southneuhof/loom-m3-core/styles/core.css'
import '../../core/__tests__/browser.css'

const form = defineForm({
  schema: z.object({ name: z.string().min(1) }),
  fields: { name: { renderer: 'text' } },
  submit: async (value) => value,
})

function mountDialog(initiallyOpen = false) {
  const open = ref(initiallyOpen)
  mountCore({
    render: () => h(DialogForm, {
      ...form, initialData: { name: 'Seed' }, open: open.value, title: 'Edit', class: 'dialog-exit-test',
      'onUpdate:open': (value: boolean) => { open.value = value },
    }, { trigger: () => h('button', { type: 'button' }, 'Open dialog') }),
  }, {})
}

const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((n) => n.textContent?.trim() === label)!

beforeEach(() => {
  const style = document.createElement('style')
  style.dataset.testid = 'dialog-exit'
  style.textContent = '.dialog-exit-test[data-closed] { animation: d-exit 60000ms linear; } @keyframes d-exit { from { opacity: 1; } to { opacity: 0; } }'
  document.head.append(style)
})

afterEach(() => document.head.querySelector('[data-testid="dialog-exit"]')?.remove())

describe('DialogForm browser lifecycle', () => {
  it('keeps form mounted during exit animation, resets on reopen, and honors opt-in portals vs overlay click', async () => {
    mountDialog(true)
    await frame()
    const input = () => document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    input().value = 'Edited'
    input().dispatchEvent(new Event('input', { bubbles: true }))
    await frame()

    button('Cancel').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"][data-closed]')).not.toBeNull())
    expect(input().value).toBe('Edited')

    button('Open dialog').click()
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"][data-open]')).not.toBeNull())
    expect(input().value).toBe('Seed')

    await Promise.all([import('@southneuhof/loom/inputs/rich-text'), import('@southneuhof/loom/inputs/calendar-period')])
    await nextTick()
    for (const className of ['tox-tinymce-aux', 'dp__menu']) {
      const portal = Object.assign(document.createElement('button'), { className, textContent: 'Portal' })
      portal.style.cssText = 'position: fixed; top: 8px; left: 8px; z-index: 1000;'
      document.body.append(portal)
      await page.elementLocator(portal).click()
      expect(document.querySelector('[role="dialog"][data-open]')).not.toBeNull()
      portal.remove()
    }

    const overlay = document.querySelector<HTMLElement>('[data-slot="dialog-overlay"][data-open]')!
    await page.elementLocator(overlay).click({ position: { x: 8, y: 8 } })
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"][data-open]')).toBeNull())
  })
})
