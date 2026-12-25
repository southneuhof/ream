<script setup lang="ts">
import { computed, normalizeClass, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { twMerge } from 'tailwind-merge'
import { icon, map, marker, tileLayer, type Map, type Marker } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import type { Coordinate } from '../../contracts'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ center: Coordinate; location?: Coordinate | null; disabled?: boolean; zoom?: number }>()
const emit = defineEmits<{ select: [value: Coordinate] }>()
const zoom = computed(() => props.zoom ?? (props.location ? 13 : 5))
const container = ref<HTMLDivElement>()
const pinIcon = icon({ iconUrl, iconRetinaUrl, shadowUrl, iconSize: [25, 41], iconAnchor: [12, 41], shadowSize: [41, 41] })
let view: Map | undefined
let pin: Marker | undefined
let observer: ResizeObserver | undefined

function sync() {
  if (!view) return
  view.panTo(props.center)
  pin?.remove()
  pin = undefined
  if (!props.location) return
  pin = marker(props.location, { draggable: !props.disabled, icon: pinIcon }).addTo(view)
  pin.on('dragend', () => {
    if (!props.disabled && pin) {
      const { lat, lng } = pin.getLatLng()
      emit('select', { lat, lng })
    }
  })
}

onMounted(() => {
  if (!container.value) return
  view = map(container.value).setView(props.center, zoom.value)
  tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(view)
  view.on('click', ({ latlng }) => { if (!props.disabled) emit('select', { lat: latlng.lat, lng: latlng.lng }) })
  observer = new ResizeObserver(() => view?.invalidateSize())
  observer.observe(container.value)
  sync()
})
watch(() => [props.center, props.location, props.disabled], sync)
watch(zoom, (value) => view?.setView(props.center, value))
onBeforeUnmount(() => { observer?.disconnect(); view?.remove() })
</script>

<template>
  <div ref="container" aria-label="Location map" v-bind="{ ...$attrs, class: twMerge('relative z-0 h-[450px] w-full', normalizeClass($attrs.class)) }" />
</template>
