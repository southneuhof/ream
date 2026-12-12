<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import { IconButton, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import Icon from '../base/Icon.vue'
import { commonProps } from './commonprops'
import { useFieldAttrs } from './useFieldAttrs'
import { alphaPercentToHex, hexAlphaToPercent, normalizeHexColor, sanitizeHexInput, sanitizePercentInput } from './color.utils'

type PresetColor = { id: string; label?: string; value: string }
defineOptions({ inheritAttrs: false })
const props = defineProps({
  presetColors: { type: Array as PropType<PresetColor[]>, default: () => [] },
  placeholder: { type: String, default: 'Select color' },
  ...commonProps,
})
const emit = defineEmits<{ 'validation:touch': [] }>()
const model = defineModel<string>({ default: '' })
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const color = computed(() => normalizeHexColor(model.value))
const rgb = computed(() => color.value.slice(0, 7) || '#FFFFFF')
const alpha = computed(() => color.value.slice(7) || 'FF')
const opacity = computed(() => hexAlphaToPercent(alpha.value))
const hexText = ref('')
const alphaText = ref('')

function resetDraft() {
  hexText.value = rgb.value.slice(1)
  alphaText.value = String(opacity.value)
}
watch(color, resetDraft, { immediate: true })

function commit(value: string) {
  model.value = value
  resetDraft()
  emit('validation:touch')
}
function setHex() {
  if (hexText.value.length === 6) commit(`#${hexText.value}${alpha.value}`)
  else resetDraft()
}
function setAlpha() {
  if (alphaText.value) commit(`${rgb.value}${alphaPercentToHex(Number(alphaText.value))}`)
  else resetDraft()
}
function setPreset(value: string) {
  const preset = normalizeHexColor(value)
  if (preset) commit(preset)
}
const inputValue = (event: Event) => (event.target as HTMLInputElement).value
</script>

<template>
  <BaseInput v-bind="fieldProps()" v-slot="{ controlBindings }">
    <Popover>
      <PopoverTrigger as-child>
        <button v-bind="{ ...nativeAttrs(), ...controlBindings, 'data-testid': 'color-trigger' }" type="button"
          class="flex min-h-14 w-full items-center gap-3 rounded-m3-xs border border-outline px-4 text-start disabled:opacity-50">
          <span class="swatch size-7 rounded-md border border-outline-variant"><span :style="{ backgroundColor: color || rgb }" /></span>
          <span class="flex-1 truncate">{{ color ? rgb.slice(1) : placeholder }}</span>
          <span>{{ opacity }}%</span><Icon name="arrow-down-s" size="sm" />
        </button>
      </PopoverTrigger>
      <PopoverContent v-if="!disabled" align="start" :side-offset="4" class="w-72 max-w-[calc(100vw-32px)] space-y-3">
        <label class="flex items-center justify-between gap-3">
          <span>Color</span>
          <input type="color" :value="rgb" class="h-9 w-20 cursor-pointer" @input="commit(`${inputValue($event).toUpperCase()}${alpha}`)" />
        </label>
        <label class="flex items-center gap-3">
          <span>Opacity</span>
          <input type="range" min="0" max="100" :value="opacity" class="min-w-0 flex-1"
            v-bind="{ 'data-testid': 'color-alpha-slider' }" @input="commit(`${rgb}${alphaPercentToHex(Number(inputValue($event)))}`)" />
        </label>
        <div class="flex items-center gap-2">
          <label class="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-outline px-2 py-1">
            <span>Hex</span>
            <input :value="hexText" class="min-w-0 w-full bg-transparent" v-bind="{ 'data-testid': 'color-hex-input' }"
              @input="(event) => { hexText = sanitizeHexInput(inputValue(event)); (event.target as HTMLInputElement).value = hexText }"
              @blur="setHex" @keydown.enter.prevent="setHex" />
          </label>
          <label class="flex items-center rounded-md border border-outline px-2 py-1">
            <input :value="alphaText" inputmode="numeric" aria-label="Opacity percentage" class="w-9 bg-transparent text-right"
              v-bind="{ 'data-testid': 'color-alpha-input' }"
              @input="(event) => { alphaText = sanitizePercentInput(inputValue(event)); (event.target as HTMLInputElement).value = alphaText }"
              @blur="setAlpha" @keydown.enter.prevent="setAlpha" />%
          </label>
          <IconButton v-if="color" variant="standard" ariaLabel="Clear color" type="button" v-bind="{ 'data-testid': 'color-clear-button' }" @click="commit('')">
            <Icon name="close" size="sm" />
          </IconButton>
        </div>
        <div v-if="presetColors.length" class="grid grid-cols-5 gap-2" role="group" aria-label="Preset colors">
          <button v-for="preset in presetColors" :key="preset.id" type="button" :aria-label="preset.label || preset.id"
            :aria-pressed="color === normalizeHexColor(preset.value)" v-bind="{ 'data-testid': 'color-preset' }"
            class="swatch h-9 rounded-md border border-outline-variant aria-pressed:ring-2 aria-pressed:ring-primary" @click="setPreset(preset.value)">
            <span :style="{ backgroundColor: normalizeHexColor(preset.value) }" />
          </button>
        </div>
      </PopoverContent>
    </Popover>
  </BaseInput>
</template>

<style scoped>
.swatch {
  overflow: hidden;
  background: conic-gradient(#ddd 25%, white 0 50%, #ddd 0 75%, white 0) 0 0 / 10px 10px;
}
.swatch > span {
  display: block;
  height: 100%;
}
</style>
