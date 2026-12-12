import { describe, expect, it } from 'vitest'
import ViewTabs from '../../composites/ViewTabs.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

describe('ViewTabs', () => {
  it('renders optional icons inside tab triggers and updates local selection', async () => {
    const changes: string[] = []
    const view = mountCore(ViewTabs, {
      label: 'Presentation',
      modelValue: 'table',
      items: [
        { value: 'table', label: 'Table', icon: 'table' },
        { value: 'cards', label: 'Cards', icon: 'layout-grid' },
      ],
      'onUpdate:modelValue': (value: string) => changes.push(value),
    })
    await flush()

    const icons = view.all('i[aria-hidden="true"]')
    expect(icons).toHaveLength(2)
    expect(icons[0]?.className).toContain('ri-table-line')
    expect(icons[1]?.className).toContain('ri-layout-grid-line')
    view.all('[role="tab"]').find((tab) => tab.textContent?.trim() === 'Cards')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flush()
    expect(changes).toEqual(['cards'])
    view.unmount()
  })
})
