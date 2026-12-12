import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App, type PropType } from 'vue'
import { z } from 'zod/v4'
import LookupInput from '../form-inputs/LookupInput.vue'
import { defineTable } from '../../../tables/defineTable'
import type { Source } from '../../../resources/source'
import type { CollectionLoadContext, CollectionMeta, CollectionResult, Load, RecordIdentity, RecordLoadContext } from '../../../contracts'
import { deferred } from '../../core/__tests__/harness'
import { FrameworkPlugin } from '../../../adapters/plugin'
import { createFrameworkQueryClient } from '../../../query/client'
import { defineResource } from '../../../resources/defineResource'
import { useResource } from '../../../resources/useResource'

vi.mock('../../core/Table.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: {
        data: { type: Array as PropType<Option[]>, default: () => [] },
        meta: Object as PropType<CollectionMeta>,
        pagination: [Boolean, String],
      },
      emits: ['row-click'],
      setup(props, { emit }) {
        return () => h('div', {
          class: props.pagination === false ? 'lookup-preview' : 'lookup-options',
        }, props.data.map((record) =>
          h('button', {
            class: 'lookup-row',
            onClick: () => emit('row-click', record),
          }, record.name),
        ))
      },
    }),
  }
})

vi.mock('../../base/Icon.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ render: () => h('span') }) }
})
vi.mock('../../inputs/SearchBox.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ render: () => h('input') }) }
})

const apps: App[] = []
const optionSchema = z.object({ id: z.string(), name: z.string() })
type Option = z.output<typeof optionSchema>
const table = defineTable({ schema: optionSchema, columns: { name: {} } })
const options = [{ id: 'one', name: 'Option one' }, { id: 'two', name: 'Option two' }]

function mountLookup(mountOptions: {
  model: unknown
  namespace?: string
  queryClient?: ReturnType<typeof createFrameworkQueryClient>
  loadDetail?: Load<RecordLoadContext & { id: RecordIdentity }, Option>
  source?: Source<CollectionLoadContext, CollectionResult<Option>>
  load?: Load<CollectionLoadContext, CollectionResult<Option>>
  searchParameters?: Record<string, unknown>
  placeholder?: string
  multi?: boolean
  closed?: boolean
}) {
  const model = ref(mountOptions.model)
  const searchParameters = ref(mountOptions.searchParameters ?? {})
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(defineComponent({
    setup: () => () => h(LookupInput, {
      table,
      ...(mountOptions.source ? { source: mountOptions.source } : mountOptions.load ? { load: mountOptions.load } : { data: options }),
      searchParameters: searchParameters.value,
      namespace: mountOptions.namespace,
      pick: 'id',
      view: 'name',
      multi: mountOptions.multi,
      placeholder: mountOptions.placeholder,
      loadDetail: mountOptions.loadDetail,
      modelValue: model.value,
      'onUpdate:modelValue': (value: unknown) => { model.value = value },
    }),
  }))
  app.use(FrameworkPlugin, { queryClient: mountOptions.queryClient ?? createFrameworkQueryClient({ retry: 0, staleTime: Infinity }) })
  app.config.idPrefix = `lookup-${apps.length}`
  app.mount(host)
  apps.push(app)
  const trigger = host.querySelector<HTMLButtonElement>('[data-slot="lookup-trigger"]')
  if (!mountOptions.closed) trigger?.click()
  const content = () => document.getElementById(trigger?.getAttribute('aria-controls') ?? '')
  return {
    host, app,
    open: () => trigger?.click(),
    model,
    setSearchParameters: (value: Record<string, unknown>) => { searchParameters.value = value },
    display: () => trigger?.textContent?.trim(),
    content,
    row: (index: number) => content()?.querySelectorAll<HTMLButtonElement>('.lookup-row')[index]!,
    save: () => [...(content()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((button) => button.textContent?.includes('Save'))!,
  }
}

async function flush() {
  await Promise.resolve()
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

describe('LookupInput selection labels', () => {
  it('shares resource reads, isolates scopes and actions, and refreshes through the resource owner', async () => {
    let name = 'Before'
    const load = vi.fn(async () => ({ data: [{ id: 'one', name }] }))
    const otherLoad = vi.fn(async () => ({ data: [{ id: 'other', name: 'Other action' }] }))
    const resource = defineResource({ key: 'lookup-sharing', identity: (record: Option) => record.id })
    const dataset = { key: resource.key, operation: 'dataset', load }
    const otherAction = { key: resource.key, operation: 'other', load: otherLoad }
    const queryClient = createFrameworkQueryClient({ retry: 0, staleTime: Infinity })
    const first = mountLookup({ model: null, source: dataset, queryClient })
    const second = mountLookup({ model: null, source: dataset, queryClient })
    const isolated = mountLookup({
      model: null,
      source: dataset,
      searchParameters: { tenant: 'isolated' },
      queryClient,
    })
    const other = mountLookup({
      model: null,
      source: otherAction,
      searchParameters: { tenant: 'isolated' },
      queryClient,
    })

    await vi.waitFor(() => {
      expect(first.row(0).textContent).toBe('Before')
      expect(second.row(0).textContent).toBe('Before')
      expect(isolated.row(0).textContent).toBe('Before')
      expect(other.row(0).textContent).toBe('Other action')
    })
    expect(load).toHaveBeenCalledTimes(2)
    expect(otherLoad).toHaveBeenCalledOnce()

    name = 'After'
    await first.app.runWithContext(() => useResource(resource)).invalidate()
    await vi.waitFor(() => {
      expect(first.row(0).textContent).toBe('After')
      expect(second.row(0).textContent).toBe('After')
      expect(isolated.row(0).textContent).toBe('After')
    })
    expect(load).toHaveBeenCalledTimes(4)
  })

  it('loads options once when opened and hydrates the selected label while closed', async () => {
    const load = vi.fn(async () => ({ data: options, meta: { total: 2, page: 1, pageSize: 5 } }))
    const view = mountLookup({ model: 'one', load, loadDetail: async () => options[0]!, searchParameters: { parentId: 'parent' }, closed: true })
    await vi.waitFor(() => expect(view.display()).toBe('Option one'))
    expect(load).not.toHaveBeenCalled()

    view.open()
    await vi.waitFor(() => expect(view.row(0)?.textContent).toBe('Option one'))
    expect(load).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledWith({
      query: { page: 1, pageSize: 5 },
      searchParameters: { parentId: 'parent' },
      signal: expect.any(AbortSignal),
    })
  })

  it('cancels stale option loads when contextual search parameters change', async () => {
    let resolveFirst!: (result: CollectionResult<Option>) => void
    let firstSignal: AbortSignal | undefined
    const first = new Promise<CollectionResult<Option>>((resolve) => { resolveFirst = resolve })
    const load = vi.fn(({ searchParameters, signal }: CollectionLoadContext) => {
      if (searchParameters?.parentId === 'first') {
        firstSignal = signal
        return first
      }
      return Promise.resolve({ data: [options[1]], meta: { total: 1, page: 1, pageSize: 5 } })
    })
    const view = mountLookup({ model: null, load, searchParameters: { parentId: 'first' } })
    await flush()

    view.setSearchParameters({ parentId: 'second' })
    await flush()
    resolveFirst({ data: [options[0]], meta: { total: 1, page: 1, pageSize: 5 } })
    await flush()

    expect(firstSignal?.aborted).toBe(true)
    expect(view.content()?.querySelector('.lookup-options .lookup-row')?.textContent).toBe('Option two')
  })

  it('emits selected multi records without scalar conversion', async () => {
    const view = mountLookup({
      model: null,
      multi: true,
    })

    await flush()
    view.row(0).click()
    view.save().click()
    await flush()

    expect(view.model.value).toEqual([options[0]])
    expect(view.display()).toBe('Option one')
    expect(view.host.querySelector('.lookup-preview .lookup-row')?.textContent).toBe('Option one')
  })

  it('keeps initial multi records and does not hydrate them as scalar IDs', async () => {
    const loadDetail = vi.fn(async ({ id }) => options.find((item) => item.id === id))
    const view = mountLookup({ model: [options[0]], multi: true, loadDetail })
    await flush()

    expect(loadDetail).not.toHaveBeenCalled()
    expect(view.display()).toBe('Option one')
    expect(view.host.querySelector('.lookup-preview .lookup-row')?.textContent).toBe('Option one')
  })

  it('preserves multi-selection records without display-only fields', async () => {
    const selection = [{ id: 'one' }]
    const view = mountLookup({ model: selection, multi: true })
    await flush()

    expect(view.model.value).toEqual(selection)
    expect(view.display()).toBe('1 Selected')
    expect(view.host.querySelectorAll('.lookup-preview .lookup-row')).toHaveLength(1)
  })

  it('keeps locally selected label without calling loadDetail', async () => {
    const loadDetail = vi.fn(async () => options[0])
    const view = mountLookup({ model: null, loadDetail })

    await flush()
    view.row(0).click()
    view.save().click()
    await flush()

    expect(view.model.value).toBe('one')
    expect(view.display()).toBe('Option one')
    expect(loadDetail).not.toHaveBeenCalled()
  })

  it('hydrates an initial scalar ID through optional loadDetail', async () => {
    let resolveDetail!: (record: (typeof options)[number]) => void
    const detail = new Promise<(typeof options)[number]>((resolve) => { resolveDetail = resolve })
    const loadDetail = vi.fn(() => detail)
    const view = mountLookup({ model: 'one', loadDetail })
    await flush()

    expect(view.display()).toBe('1 Selected')
    resolveDetail(options[0])
    await flush()

    expect(loadDetail).toHaveBeenCalledWith(expect.objectContaining({
      id: 'one',
      searchParameters: {},
      signal: expect.any(AbortSignal),
    }))
    expect(view.display()).toBe('Option one')
  })

  it('uses an incoming object label without loadDetail', async () => {
    const loadDetail = vi.fn(async () => options[0])
    const view = mountLookup({ model: options[0], loadDetail })
    await flush()

    expect(view.display()).toBe('Option one')
    expect(loadDetail).not.toHaveBeenCalled()
  })

  it('falls back to Selected when scalar hydration is unavailable', async () => {
    const view = mountLookup({ model: 'one' })
    await flush()

    expect(view.display()).toBe('1 Selected')
  })

  it('uses placeholder for an empty selection', async () => {
    const view = mountLookup({ model: null, placeholder: 'Choose option' })
    await flush()

    expect(view.display()).toBe('Choose option')
  })

  it('treats an empty string as an empty selection', async () => {
    const loadDetail = vi.fn(async () => options[0])
    const view = mountLookup({ model: '', placeholder: 'Choose option', loadDetail })
    await flush()

    expect(view.display()).toBe('Choose option')
    expect(loadDetail).not.toHaveBeenCalled()
  })

  it('hydrates a different external scalar ID', async () => {
    const loadDetail = vi.fn(async ({ id }) => options.find((item) => item.id === id))
    const view = mountLookup({ model: 'one', loadDetail })
    await flush()
    expect(view.display()).toBe('Option one')

    view.model.value = 'two'
    await flush()

    expect(loadDetail).toHaveBeenCalledTimes(2)
    expect(view.display()).toBe('Option two')
  })

  it('keeps a cleared staged choice when hydration resolves', async () => {
    const detail = deferred<Option>()
    const view = mountLookup({ model: 'one', loadDetail: () => detail.promise })
    await flush()

    await flush()
    view.row(0).click()
    detail.resolve(options[0]!)
    await flush()
    view.save().click()
    await flush()

    expect(view.model.value).toBeNull()
    expect(view.display()).toBe('Select')
  })

})
