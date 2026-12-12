<script setup lang="ts">
import { computed, ref, type PropType } from 'vue'
import { Button, Card, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import { getOutsideInteractionSelectors } from '../../../utilities/outside-interaction'
import type { Coordinate, LocationOperations } from '../../../contracts/location'
import LocationInput from './LocationInput.vue'
import BaseInput from '../../inputs/BaseInput.vue'
import { commonProps } from '../../inputs/commonprops'
import Icon from '../../base/Icon.vue'

const props = defineProps({
  ...commonProps,
  mapProvider: { type: String as PropType<'google' | 'openstreetmap'>, default: 'openstreetmap' },
  operations: { type: Object as PropType<LocationOperations>, required: true },
  addLabel: { type: String, default: 'Add location' },
  emptyLabel: { type: String, default: 'No locations added yet' },
})
const modelValue = defineModel<Coordinate[]>()
const emit = defineEmits<{ 'validation:touch': [] }>()
const locations = computed(() => modelValue.value ?? [])
const entries = computed(() => props.disabled ? locations.value : [null, ...locations.value])
const draft = ref<Coordinate | null>()
const outsideInteractionSelectors = () => [...getOutsideInteractionSelectors(), '.map-search']

function update(next: Coordinate[]) {
  if (props.disabled) return
  modelValue.value = next
  emit('validation:touch')
}
function save(index: number, close: () => void) {
  const point = draft.value
  if (!point || props.disabled) return
  update(index < 0 ? [...locations.value, { ...point }] : locations.value.map((item, position) => position === index ? { ...point } : item))
  close()
}
</script>

<template>
  <BaseInput v-bind="props" group-label v-slot="{ controlBindings }">
    <div v-bind="controlBindings" role="group" class="flex flex-wrap gap-3">
      <div v-for="(item, index) in entries" :key="item ? `${index}-${item.lat}-${item.lng}` : 'add'"
        :class="item ? 'flex items-center gap-1' : 'w-full'">
        <Dialog @update:open="(open) => { draft = open && item ? { ...item } : null }" v-slot="{ close }">
          <DialogTrigger :disabled="props.disabled" as-child>
            <Card v-if="item" as="button" v-bind="{ type: 'button' }" variant="filled" :disabled="props.disabled"
              :interactive="!props.disabled" class="bg-surface-container-high max-w-fit flex-row items-center gap-2 px-3 py-2 text-sm tabular-nums">
              <Icon name="map-pin" /> <span>{{ item.lat }}, {{ item.lng }}</span>
            </Card>
            <Button v-else type="button" variant="outlined">
              <template #leading><Icon name="add" /></template>
              {{ addLabel }}
            </Button>
          </DialogTrigger>
          <DialogContent v-if="!props.disabled" show-close class="min-w-0 max-h-[95vh]" :preserve-outside-interaction="outsideInteractionSelectors()">
            <DialogHeader>
              <DialogTitle>{{ item ? 'Edit location' : addLabel }}</DialogTitle>
              <DialogDescription>{{ item ? 'Update the selected coordinates and save.' : 'Select a location on the map and save.' }}</DialogDescription>
            </DialogHeader>
            <LocationInput v-model="draft" :operations="operations" :map-provider="mapProvider" />
            <DialogFooter>
              <Button type="button" variant="text" @click="close()">Cancel</Button>
              <Button type="button" :disabled="!draft" @click="save(index - 1, close)">Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <IconButton v-if="item && !props.disabled" type="button" variant="standard" tone="error"
          :ariaLabel="`Remove location ${index}`" @click="update(locations.filter((_, i) => i !== index - 1))"><Icon name="close" /></IconButton>
      </div>
      <p v-if="!locations.length" class="text-sm text-on-surface-variant">{{ emptyLabel }}</p>
    </div>
  </BaseInput>
</template>
