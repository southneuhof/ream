<script setup lang="ts">
import { GoogleMap, Marker } from 'vue3-google-map'
import type { Coordinate } from '../../../contracts/location'

defineProps<{
  apiKey: string
  center: Coordinate
  location?: Coordinate | null
}>()

const emit = defineEmits<{ select: [coordinate: Coordinate] }>()

function select(event: { latLng?: { lat: () => number; lng: () => number } | null }) {
  if (event.latLng) emit('select', { lat: event.latLng.lat(), lng: event.latLng.lng() })
}
</script>

<template>
  <GoogleMap
    class="h-[450px] w-full"
    :api-key="apiKey"
    :center="center"
    :zoom="14"
    :disable-default-ui="true"
    :zoom-control="true"
    @click="select"
  >
    <Marker v-if="location" :options="{ position: location, draggable: true }" @dragend="select" />
  </GoogleMap>
</template>
