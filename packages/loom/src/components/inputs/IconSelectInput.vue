<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMediaQuery, useVirtualList } from '@vueuse/core'
import BaseInput from './BaseInput.vue'
import SearchBox from './SearchBox.vue'
import { commonProps } from './commonprops'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import { extractRemixiconClassNamesFromStyleSheets, filterRemixiconClassNames, normalizeRemixiconClass, toIconRows } from './iconSelect.utils'

const ROW_HEIGHT = 44

const props = defineProps(commonProps)

const emit = defineEmits<{
  (event: 'validation:touch'): void
}>()

const modelValue = defineModel<string>()

const query = ref('')
const allIcons = ref<string[]>([])

const selectedClass = computed(() => normalizeRemixiconClass(modelValue.value))
const filteredIcons = computed(() => filterRemixiconClassNames(allIcons.value, query.value))
const widePicker = useMediaQuery('(min-width: 640px)')
const columns = computed(() => widePicker.value ? 12 : 5)
const iconRows = computed(() => toIconRows(filteredIcons.value, columns.value))

const { list: virtualRows, containerProps, wrapperProps } = useVirtualList(iconRows, {
  itemHeight: ROW_HEIGHT,
  overscan: 8,
})

function pickIcon(iconClass: string) {
  modelValue.value = iconClass
  emit('validation:touch')
}

function openPicker() {
  if (!props.disabled && !allIcons.value.length) allIcons.value = extractRemixiconClassNamesFromStyleSheets(Array.from(document.styleSheets))
}
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div class="flex w-full flex-col gap-2">
      <div class="flex items-center gap-3">
        <Dialog>
          <DialogTrigger as-child>
            <Button
              v-bind="controlBindings"
              type="button"
              variant="tonal"
              class="min-w-0 max-w-full"
              @click="openPicker"
            >
              <template v-if="selectedClass" #leading>
                <i :class="selectedClass" class="text-lg"></i>
              </template>
              <span class="truncate">{{ selectedClass || 'Select icon' }}</span>
            </Button>
          </DialogTrigger>
          <DialogContent v-if="!disabled" show-close class="w-[calc(100%-1.5rem)] min-w-0 max-w-6xl max-h-[95vh]">
            <DialogHeader class="flex-row items-center gap-2 border-b border-outline-variant pb-4 sm:gap-3">
              <DialogTitle class="sr-only">Select icon</DialogTitle>
              <DialogDescription class="sr-only">Search for an icon or choose one from the list.</DialogDescription>
              <SearchBox
                v-model="query"
                :debounced="false"
                placeholder="Search icons..."
                class="min-w-0 flex-1"
              />
              <Button type="button" variant="outlined" @click="pickIcon('')" :disabled="disabled || !selectedClass">Clear</Button>
            </DialogHeader>

            <div v-if="!filteredIcons.length" class="flex h-full items-center justify-center text-sm text-muted">
              No icons found.
            </div>

            <div
              v-else
              v-bind="containerProps"
              class="h-[60vh] overflow-y-auto"
            >
              <div v-bind="wrapperProps">
                <div
                  v-for="row in virtualRows"
                  :key="row.index"
                  class="grid justify-items-center gap-1"
                  :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, height: `${ROW_HEIGHT}px` }"
                >
                  <IconButton
                    v-for="iconClass in row.data"
                    :key="iconClass"
                    :variant="selectedClass === iconClass ? 'outlined' : 'standard'"
                    type="button"
                    :ariaLabel="iconClass"
                    v-bind="{ title: iconClass }"
                    @click="pickIcon(iconClass)"
                  >
                    <i :class="iconClass" class="text-xl"></i>
                  </IconButton>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  </BaseInput>
</template>
