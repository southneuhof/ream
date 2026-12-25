<script setup lang="ts">
import { Popover, PopoverAnchor, PopoverContent } from '@southneuhof/loom-m3-vue'
import { computed, defineAsyncComponent, onBeforeUnmount, reactive, ref, useId, watch, type InputHTMLAttributes, type PropType } from 'vue'
import { getOutsideInteractionSelectors } from '../../../utilities/outside-interaction'
import type { Coordinate, LocationOperations, LocationPrediction } from '../../../contracts'
import { commonProps } from '../../inputs/commonprops'
import { fieldAttrs, nativeAttrs } from '../../inputs/fieldAttrs'
import OpenStreetMap from '../../utils/OpenStreetMap.vue'
import SearchBox from '../../inputs/SearchBox.vue'
import BaseInput from '../../inputs/BaseInput.vue'
import Icon from '../../base/Icon.vue'
import LoadingState from '../../base/LoadingState.vue'

const GoogleMapView = defineAsyncComponent(() => import('./GoogleMapView.vue'))
defineOptions({ inheritAttrs: false })
const props = defineProps({
  ...commonProps,
  mapProvider: { type: String as PropType<'google' | 'openstreetmap'>, default: 'google' },
  operations: { type: Object as PropType<LocationOperations>, required: true },
})
const modelValue = defineModel<Coordinate | null>()
const emit = defineEmits<{ 'validation:touch': [] }>()

type Slot = 'config' | 'search' | 'location'
const query = ref('')
const searchOpen = ref(false)
const active = ref(-1)
const searchAnchor = ref<HTMLDivElement>()
const resultsId = useId()
const predictions = ref<readonly LocationPrediction[]>([])
const selected = ref<{ point: Coordinate; label: string }>()
const apiKey = ref<string>()
const error = ref<{ message: string; retry: () => void; actionLabel?: string }>()
const pending = reactive<Record<Slot, boolean>>({ config: false, search: false, location: false })
const controllers: Partial<Record<Slot, AbortController>> = {}
let timer: ReturnType<typeof setTimeout> | undefined

const center = computed(() => modelValue.value ?? { lat: -1.2100164677737193, lng: 117.56306695042623 })
const loading = computed(() => pending.location || pending.config)
const searchPlaceholder = computed(() => {
  const p = modelValue.value
  if (!p) return 'Search location...'
  return selected.value?.point.lat === p.lat && selected.value.point.lng === p.lng ? selected.value.label : `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`
})
const provider = () => props.mapProvider === 'openstreetmap' ? { mapProvider: props.mapProvider } : {}
const focusSearch = () => searchAnchor.value?.querySelector('input')?.focus()
const showSearch = () => { searchOpen.value = Boolean(query.value.trim()) }
const abort = (slot: Slot) => { controllers[slot]?.abort(); pending[slot] = false }
const stopSearch = () => { clearTimeout(timer); abort('search'); predictions.value = [] }

async function run<T>(slot: Slot, read: (signal: AbortSignal) => T | Promise<T>, apply: (result: T) => void, fail: (reason: unknown) => void) {
  abort(slot)
  const { signal } = controllers[slot] = new AbortController()
  pending[slot] = true; error.value = undefined
  try { const result = await read(signal); if (!signal.aborted) apply(result) }
  catch (reason) { if (!signal.aborted) fail(reason) }
  finally { if (!signal.aborted) pending[slot] = false }
}
function choose(point: Coordinate | null, label?: string) {
  if (props.disabled) return
  abort('location'); query.value = ''; searchOpen.value = false; error.value = undefined
  selected.value = point && label ? { point, label } : undefined
  modelValue.value = point && { lat: point.lat, lng: point.lng }
  emit('validation:touch')
}
const loadConfig = () => run('config', (signal) => props.operations.mapConfig({ ...provider(), signal }), (r) => { apiKey.value = r.apiKey }, () => { error.value = { message: 'Unable to load map.', retry: loadConfig } })
function autocomplete(input: string) {
  searchOpen.value = true
  return run('search', (signal) => props.operations.autocomplete({ ...provider(), input, signal }), (r) => { predictions.value = r },
    () => { searchOpen.value = false; error.value = { message: 'Location search failed.', retry: () => autocomplete(query.value) } })
}
const locate = (read: (signal: AbortSignal) => Promise<Coordinate>, retry: () => void, label?: string) => run('location', read, (p) => choose(p, label), (reason) => {
  const denied = Boolean(reason && typeof reason === 'object' && 'code' in reason && reason.code === 1)
  error.value = { message: label !== undefined ? 'Unable to load location.' : denied ? 'User denied geolocation' : 'Unable to find your location.', retry }
})
function selectPrediction(prediction: LocationPrediction) {
  focusSearch(); searchOpen.value = false
  return locate(async (signal) => props.operations.detail({ ...provider(), id: prediction.id, signal }),
    () => selectPrediction(prediction), [prediction.primaryText, prediction.secondaryText].filter(Boolean).join(', '))
}
function getCurrentLocation() {
  if (!navigator.geolocation) {
    error.value = { message: 'Device location is not supported in this browser. Search for a location or pick a point on the map.', actionLabel: 'Search location', retry: focusSearch }
    return
  }
  return locate((signal) => new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
    ({ coords }) => { if (!signal.aborted) resolve({ lat: coords.latitude, lng: coords.longitude }) }, reject)), getCurrentLocation)
}
function searchKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') searchOpen.value = false
  else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault(); showSearch()
    const count = predictions.value.length, down = event.key === 'ArrowDown'
    if (count) active.value = active.value < 0 ? (down ? 0 : count - 1) : (active.value + (down ? 1 : count - 1)) % count
  } else if (event.key === 'Enter' && searchOpen.value) {
    event.preventDefault()
    if (predictions.value[active.value]) void selectPrediction(predictions.value[active.value]!)
  }
}
const searchBindings = computed<InputHTMLAttributes>(() => ({
  role: 'combobox', 'aria-label': 'Search location', 'aria-autocomplete': 'list',
  'aria-expanded': searchOpen.value, 'aria-controls': resultsId,
  'aria-activedescendant': active.value < 0 ? undefined : `${resultsId}-${active.value}`,
  onFocus: showSearch, onClick: showSearch, onKeydown: searchKeydown,
}))

watch(query, (value) => {
  stopSearch(); abort('location'); error.value = undefined; active.value = -1; showSearch()
  if (!searchOpen.value) return
  pending.search = true
  if (props.mapProvider === 'openstreetmap') timer = setTimeout(() => void autocomplete(value), 300)
  else void autocomplete(value)
})
watch(modelValue, () => abort('location'))
watch(() => props.mapProvider, () => { stopSearch(); abort('location'); query.value = ''; apiKey.value = undefined; void loadConfig() }, { immediate: true })
onBeforeUnmount(() => { stopSearch(); abort('location'); abort('config') })
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <div class="location-preview relative isolate overflow-hidden rounded-2xl border border-outline-variant bg-surface-container outline outline-1 outline-outline/[24%] -outline-offset-1">
      <OpenStreetMap v-if="mapProvider === 'openstreetmap'" :center="center" :location="modelValue" :disabled="props.disabled" @select="choose($event)" />
      <GoogleMapView v-else-if="apiKey" :api-key="apiKey" :center="center" :location="modelValue" @select="choose($event)" />
      <div class="map-top-shade pointer-events-none absolute inset-x-0 top-0 z-[900] h-40" aria-hidden="true" />
      <div class="absolute inset-x-3 top-3 z-[1000] sm:right-auto sm:w-[min(28rem,calc(100%-1.5rem))]">
        <Popover v-model:open="searchOpen">
          <PopoverAnchor as-child>
            <div ref="searchAnchor" class="map-search relative w-full rounded-full text-on-surface">
              <SearchBox v-model="query" v-bind="{ ...nativeAttrs($attrs, controlBindings), ...searchBindings }" :debounced="false" :clearable="false" :placeholder="searchPlaceholder" class="pe-22" />
              <div class="absolute inset-y-0 right-1 flex items-center">
                <button v-if="modelValue" type="button" class="inline-flex size-10 items-center justify-center rounded-full hover:bg-on-surface/[8%] disabled:opacity-50" aria-label="Clear location" :disabled="props.disabled" @click="choose(null)"><Icon name="close" /></button>
                <button type="button" class="inline-flex size-10 items-center justify-center rounded-full hover:bg-on-surface/[8%] disabled:opacity-50" aria-label="Use current location" :disabled="props.disabled || loading" @click="getCurrentLocation"><Icon name="crosshair" /></button>
              </div>
            </div>
          </PopoverAnchor>
          <PopoverContent match-width class="location-search-results gap-0 p-1 max-h-72 overflow-y-auto" align="start" :side-offset="4" :auto-focus-on-open="false" :restore-focus-on-close="false" :preserve-outside-interaction="[...getOutsideInteractionSelectors(), '.map-search']">
            <LoadingState v-if="pending.search" size="sm" label="Searching…" class="min-h-24 px-4 py-5" />
            <div v-else-if="!predictions.length && !error" role="status" class="flex min-h-24 flex-col items-center justify-center gap-1 px-4 py-5 text-center text-sm">
              <span>No results</span><span class="text-muted">Try another place or address.</span>
            </div>
            <div v-else-if="predictions.length" :id="resultsId" role="listbox" aria-label="Location search results" data-slot="menu-viewport">
              <button v-for="(prediction, index) in predictions" :key="prediction.id" type="button" tabindex="-1" data-slot="menu-item"
                v-bind="{ id: `${resultsId}-${index}`, role: 'option', 'aria-selected': active === index }"
                :data-highlighted="active === index ? '' : undefined" @pointerdown.prevent @pointermove="active = index" @click="selectPrediction(prediction)">
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-on-surface/[5%] text-muted"><Icon name="map-pin" /></span>
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span class="text-sm font-medium leading-5">{{ prediction.primaryText }}</span>
                  <span v-if="prediction.secondaryText" class="text-xs leading-5 text-muted">{{ prediction.secondaryText }}</span>
                </span>
              </button>
            </div>
          </PopoverContent>
        </Popover>
        <div v-if="error" role="alert" class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-surface px-3 py-2 text-sm text-on-surface shadow-md">
          <span>{{ error.message }}</span>
          <button type="button" class="rounded px-1 py-1 font-medium text-primary underline underline-offset-4" :disabled="loading || pending.search" @click="error.retry()">{{ error.actionLabel ?? 'Try again' }}</button>
        </div>
      </div>
    </div>
  </BaseInput>
</template>

<style scoped>
.location-preview { clip-path: inset(0 round 1rem); }
.map-top-shade { background: linear-gradient(to bottom, rgb(0 0 0 / 10%), transparent), linear-gradient(to bottom, color-mix(in srgb, var(--md-sys-color-surface) 65%, transparent), transparent); backdrop-filter: blur(3px); mask-image: linear-gradient(black, transparent); }
.location-preview :deep(.leaflet-top.leaflet-left) { top: auto; right: 12px; bottom: 32px; left: auto; }
.location-preview :deep(.leaflet-control-zoom) { margin: 0; overflow: hidden; border: 0; border-radius: 12px; box-shadow: 0 2px 8px #0002; }
.location-preview :deep(.leaflet-control-zoom a) { background: var(--md-sys-color-surface); color: var(--md-sys-color-on-surface); }
@media (prefers-reduced-transparency: reduce) { .map-top-shade { background: var(--md-sys-color-surface); backdrop-filter: none; mask-image: none; } }
</style>
