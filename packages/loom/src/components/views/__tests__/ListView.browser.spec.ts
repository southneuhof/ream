import { describe, expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import { h } from 'vue'
import { z } from 'zod'
import { frame } from '../../inputs/__tests__/harness'
import { mountCore } from '../../core/__tests__/harness'
import ListView from '../ListView.vue'
import TextInput from '../../inputs/TextInput.vue'
import type { ListFilterField } from '../contracts'
import toolbarStyles from '../../../test/tailwind.browser.css?inline'

function installStyles() {
  const style = Object.assign(document.createElement('style'), { textContent: toolbarStyles })
  document.head.append(style)
  onTestFinished(() => style.remove())
}

describe('ListView browser layout', () => {
  it('keeps sticky actions clear of the first cell and aligns toolbar controls across widths', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    onTestFinished(() => page.viewport(viewport.width, viewport.height))
    installStyles()
    const { host } = mountCore(ListView, {
      title: 'Roles',
      table: {
        schema: z.object({ name: z.string(), status: z.string() }),
        columns: { name: { label: 'Name' }, status: { label: 'Status' } },
        data: [{ name: 'Administrator', status: 'Active' }],
      },
      export: { formats: ['xlsx'] },
      filters: {
        schema: z.object({ status: z.string().optional(), depot: z.string().optional() }),
        fields: { status: { label: 'Status', renderer: 'text' }, depot: { label: 'Depot', renderer: 'text' } },
        inlineKeys: ['status'],
        queryKeys: ['status', 'depot'],
        toDraft: () => ({}),
      },
    }, {
      slots: {
        'row-actions': () => h('button', { style: 'width: 210px' }, 'Manage account'),
        'inline-filters': ({ field }: { field: (key: 'status') => ListFilterField<string> }) =>
          h(TextInput, { ...field('status').input, class: 'w-32' }),
      },
    })

    host.style.width = '300px'
    await frame()
    const row = host.querySelector('tbody tr')!
    const actions = row.lastElementChild!
    expect(actions.getBoundingClientRect().left).toBeGreaterThanOrEqual(row.firstElementChild!.getBoundingClientRect().right)
    host.style.width = '700px'
    await frame()
    expect(getComputedStyle(actions).position).toBe('sticky')
    host.style.width = '100%'

    for (const width of [1280, 390]) {
      await page.viewport(width, 720)
      const search = page.getByRole('search').element().getBoundingClientRect()
      let right = search.right
      for (const name of ['Filter', 'Columns', 'Export']) {
        const rect = (await page.getByRole('button', { name, exact: true }).findElement()).getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(right)
        right = rect.right
      }
      expect(right).toBeLessThanOrEqual(width)
    }
  })
})
