import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { z } from 'zod'
import Detail from '../Detail.vue'
import { defineDetail } from '../../../details'
import { flush, mountCore } from './harness'

const schema = z.object({ name: z.string(), rel_section_name: z.string() })
const fields = {
  name: { label: 'Name' },
  section: { label: 'Section', emphasis: 'muted' as const, read: (r: { rel_section_name: string }) => r.rel_section_name },
}
const record = { name: 'Admin', rel_section_name: 'Zone 1' }

describe('Detail core', () => {
  it('renders controlled data, muted emphasis, multiline text, sections, renderers, and slots', async () => {
    const defined = defineDetail({
      schema, fields,
      sections: [{ title: 'Identity', fields: ['name'] }, { title: 'Assignment', description: 'Zone', fields: ['section'] }],
    })
    const view = mountCore(Detail, { ...defined, data: { ...record, name: 'Line 1\nLine 2' } })
    await flush()
    expect(view.all('th[scope="colgroup"]').map((n) => n.textContent)).toEqual(['Identity', 'AssignmentZone'])
    expect(view.all('th[scope="row"]').map((n) => n.textContent)).toEqual(['Name', 'Section'])
    expect(view.all('tbody tr:has(th[scope="row"]) td:last-child').map((c) => c.classList.contains('text-on-surface-variant'))).toEqual([false, true])
    expect(view.find('td span.whitespace-pre-line')?.textContent).toBe('Line 1\nLine 2')

    const Chip = defineComponent({ props: { value: null }, setup: (p) => () => h('em', String(p.value)) })
    const custom = mountCore(Detail, {
      schema, fields: { name: { label: 'Name', renderer: 'chip' }, section: fields.section }, data: record,
    }, { renderers: { display: { chip: Chip } }, slots: { 'value:section': (s) => h('strong', String(s.value)) } })
    await flush()
    expect(custom.find('td em')?.textContent).toBe('Admin')
    expect(custom.find('td strong')?.textContent).toBe('Zone 1')
  })

  it('reuses composite IDs, aborts stale loads on ID change, and renders loading, missing, and error states', async () => {
    const compositeLoad = vi.fn(async ({ id }: { id: { left: number; right: number } }) => ({ ...record, name: `Admin ${id.left}` }))
    const cached = mountCore(Detail, { schema, fields, id: { left: 7, right: 2 }, source: { key: 'admin', operation: 'detail', load: compositeLoad } })
    await vi.waitFor(() => expect(cached.text()).toContain('Admin 7'))
    await cached.setProps({ id: { right: 2, left: 7 } })
    expect(compositeLoad).toHaveBeenCalledOnce()
    await cached.exposed().refresh()
    expect(compositeLoad).toHaveBeenCalledTimes(2)

    const pending = Promise.withResolvers<typeof record | undefined>()
    const load = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...record, name: 'Second' })
    const view = mountCore(Detail, { schema, fields, id: 1, load })
    expect(view.find('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Loading…')
    await view.setProps({ id: 2 })
    await flush()
    expect(load.mock.calls[0][0].signal.aborted).toBe(true)
    expect(view.text()).toContain('Second')
    pending.resolve(record)
    await flush()
    expect(view.text()).not.toContain('Admin')

    const missing = mountCore(Detail, { schema, fields, load: async () => undefined })
    await flush(10)
    expect(missing.text()).toContain('Record not found.')
    const failing = mountCore(Detail, { schema, fields, load: async () => { throw new Error('Load failed') } })
    await flush(10)
    expect(failing.find('[role="alert"]')?.textContent).toContain('Load failed')
  })
})
