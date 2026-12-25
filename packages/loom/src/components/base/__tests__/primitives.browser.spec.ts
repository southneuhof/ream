import '@southneuhof/loom-m3-core/styles/core.css'
import { page, userEvent } from 'vitest/browser'
import { afterEach, describe, expect, it } from 'vitest'
import { createApp, h, nextTick, ref, type Component } from 'vue'
import ImagePreview from '../ImagePreview.vue'
import ViewTabs from '../../composites/ViewTabs.vue'

const apps: Array<ReturnType<typeof createApp>> = []

function mount(component: Component, props: Record<string, unknown> = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({ render: () => h(component, props) })
  app.mount(host)
  apps.push(app)
  return host
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('shared primitive browser behavior', () => {
  it('returns focus on ImagePreview Escape and snaps ViewTabs drag and keyboard navigation', async () => {
    mount(ImagePreview, { imageURL: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' })
    const trigger = page.getByRole('button', { name: 'Preview image' })
    await trigger.click()
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()

    const selected = ref('table')
    const host = mount({
      render: () => h(ViewTabs, {
        label: 'Presentation',
        modelValue: selected.value,
        'onUpdate:modelValue': (value: string) => { selected.value = value },
        items: [{ value: 'table', label: 'Table' }, { value: 'list', label: 'List' }, { value: 'cards', label: 'Cards' }, { value: 'map', label: 'Map', disabled: true }],
      }),
    })
    host.style.setProperty('--md-ref-typeface-plain', 'Arial, sans-serif')
    await nextTick()
    const list = page.getByRole('tab', { name: 'List' })
    const cards = page.getByRole('tab', { name: 'Cards' })
    await userEvent.dragAndDrop(list, cards)
    await expect.element(cards).toHaveFocus()
    const left = list.element().getBoundingClientRect().left
    await userEvent.keyboard('{ArrowLeft}')
    await expect.element(list).toHaveFocus()
    expect(list.element().getBoundingClientRect().left).toBe(left)
    expect(selected.value).toBe('list')
  })
})
