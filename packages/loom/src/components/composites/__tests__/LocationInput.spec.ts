import { onTestFinished, describe, expect, it, vi } from 'vitest'
import type { Coordinate, LocationOperations, LocationPrediction } from '../../../contracts'
import LocationInput from '../form-inputs/LocationInput.vue'
import { mountInput } from '../../inputs/__tests__/harness'
import { flush } from '../../core/__tests__/harness'
import { createFrameworkQueryClient } from '../../../query/client'

vi.mock('vue3-google-map', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    GoogleMap: defineComponent({
      props: { apiKey: String }, emits: ['click'],
      setup: (p, { emit, slots }) => () => h('div', { class: 'location-map', 'data-api-key': p.apiKey, onClick: () => emit('click', { latLng: { lat: () => -5, lng: () => 110 } }) }, slots.default?.()),
    }),
    Marker: defineComponent({ render: () => h('div') }),
  }
})

const harbor = { lat: -6, lng: 111 }
const operations: LocationOperations = {
  mapConfig: async () => ({ apiKey: 'map-key' }),
  autocomplete: async () => [{ id: 'harbor', primaryText: 'Harbor' }],
  detail: async () => harbor,
}

async function mountLocation(overrides: Partial<LocationOperations> = {}) {
  const view = mountInput<Coordinate | null | undefined>(LocationInput, {
    model: undefined, props: { operations: { ...operations, ...overrides } },
    queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
  })
  await flush()
  const input = view.find<HTMLInputElement>('input[role="combobox"]')
  return { ...view, input, async search(v: string) { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); await flush() } }
}

function mockPosition() {
  const orig = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
  let cb!: PositionCallback
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (s: PositionCallback) => { cb = s } } })
  onTestFinished(() => orig ? Object.defineProperty(navigator, 'geolocation', orig) : Reflect.deleteProperty(navigator, 'geolocation'))
  return () => cb({ coords: { latitude: -5, longitude: 110, accuracy: 1, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: 1 })
}

describe('LocationInput', () => {
  it('handles map click, autocomplete keyboard selection, empty/Escape, clear, and config error', async () => {
    const detail = vi.fn(async () => ({ ...harbor, name: 'Harbor' }))
    const view = await mountLocation({ detail })
    await vi.dynamicImportSettled()
    expect(view.find('.location-map').getAttribute('data-api-key')).toBe('map-key')
    view.find('.location-map').click()
    await flush()
    expect(view.model.value).toEqual({ lat: -5, lng: 110 })
    await view.search('harbor')
    for (const key of ['ArrowDown', 'Enter']) view.input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await flush()
    expect(detail).toHaveBeenCalledWith({ id: 'harbor', signal: expect.any(AbortSignal) })
    expect(view.model.value).toEqual(harbor)
    view.click('Clear location')
    await flush()
    expect(view.model.value).toBeNull()
    view.cleanup()

    const empty = await mountLocation({ autocomplete: async () => [] })
    await empty.search('missing')
    expect(document.body.textContent).toContain('No results')
    empty.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(document.body.textContent).not.toContain('No results')
    empty.cleanup()

    const failed = await mountLocation({ mapConfig: async () => { throw new Error('Failed') } })
    expect(failed.host.textContent).toContain('Unable to load map.')
  })

  it('aborts stale autocomplete and ignores stale geolocation after prediction', async () => {
    const first = Promise.withResolvers<readonly LocationPrediction[]>()
    let firstSignal: AbortSignal | undefined
    const view = await mountLocation({
      autocomplete({ input, signal }) { if (input !== 'first') return [{ id: 'latest', primaryText: 'Latest' }]; firstSignal = signal; return first.promise },
    })
    await view.search('first')
    await view.search('latest')
    first.reject(new Error('Stale failure'))
    await flush()
    expect(firstSignal?.aborted).toBe(true)
    expect(document.body.textContent).toContain('Latest')
    view.cleanup()

    const resolveGeo = mockPosition()
    const pendingDetail = Promise.withResolvers<Coordinate>()
    const geo = await mountLocation({ detail: () => pendingDetail.promise })
    geo.click('Use current location')
    await geo.search('harbor')
    document.querySelector<HTMLElement>('[role="option"]')!.click()
    await flush()
    resolveGeo()
    await flush()
    expect(geo.model.value).toBeUndefined()
    pendingDetail.resolve(harbor)
    await flush()
    expect(geo.model.value).toEqual(harbor)
  })
})
