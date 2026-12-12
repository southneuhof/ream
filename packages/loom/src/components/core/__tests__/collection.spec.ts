import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { useCollection } from '../useCollection'
import { flush, mountCore } from './harness'

describe('useCollection', () => {
  it('reloads the current query on refresh and restores the initial query on reset', async () => {
    const pages: unknown[] = []
    const Host = defineComponent({
      setup(_, { expose }) {
        const reader = useCollection(() => ({
          namespace: 'collection-test',
          load: ({ query }) => {
            pages.push(query.page)
            return { data: [{ name: `Page ${query.page}` }] }
          },
        }))
        expose({ updateQuery: reader.updateQuery, refresh: reader.refresh, resetQuery: reader.resetQuery })
        return () => h('p', reader.records.value[0]?.name)
      },
    })
    const view = mountCore(Host, {})
    const reader = view.exposed()
    await flush()
    expect(view.text()).toBe('Page 1')

    reader.updateQuery({ page: 2 })
    await flush()
    expect(view.text()).toBe('Page 2')
    await reader.refresh()
    expect(pages).toEqual([1, 2, 2])

    reader.resetQuery()
    await flush()
    expect(view.text()).toBe('Page 1')
    view.unmount()
  })
})
