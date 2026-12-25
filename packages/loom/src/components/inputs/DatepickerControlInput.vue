<script setup lang="ts" generic="T extends ModelValue | undefined">
import { nextTick, onMounted, ref } from 'vue'
import Datepicker, { type ModelValue } from '@vuepic/vue-datepicker'
import { useFrameworkUi } from '../../runtime'
import Icon from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import { periodProps } from './dateInput.utils'

const props = defineProps({ ...periodProps, period: { type: String as () => 'month' | 'year', required: true }, minDate: String })
const model = defineModel<T>({ required: true })
const emit = defineEmits<{ 'validation:touch': [] }>()
const ui = useFrameworkUi()
const focused = ref(false), updated = ref(false), container = ref<HTMLElement | null>(null)
const display = (date: Date) => date.toLocaleDateString(props.locale, { year: 'numeric', month: props.period === 'month' ? 'long' : undefined })
function blur() { if (!updated.value) emit('validation:touch'); updated.value = false }
async function scrollCurrentYear() {
  if (props.period !== 'year') return
  await nextTick()
  requestAnimationFrame(() => {
    const year = String(new Date().getFullYear())
    Array.from(container.value?.querySelectorAll('.dp__overlay_cell') ?? []).find((c) => c.textContent?.trim() === year)?.scrollIntoView({ block: 'center' })
  })
}
onMounted(() => { if (props.inline) void scrollCurrentYear() })
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div ref="container">
      <Datepicker v-model="model" :month-picker="period === 'month'" :year-picker="period === 'year'"
        :disabled="controlBindings.disabled" :required="controlBindings.required" :placeholder="placeholder" :inline="inline" :min-date="minDate"
        :format="display" :dark="ui.colorPreference().value === 'dark'" :teleport="teleport"
        :config="{ allowPreventDefault: false, allowStopPropagation: true }" class="pointer-events-auto"
        @open="scrollCurrentYear" @focusout.stop @update:model-value="updated = true" @blur="blur">
        <template #dp-input="picker">
          <input v-bind="controlBindings" data-test-id="dp-input" :value="picker.value" :placeholder="placeholder" inputmode="none" readonly autocomplete="off"
            class="dp__input dp__input_icon_pad dp__input_readonly dp__input_reg"
            :class="{ dp__pointer: !controlBindings.disabled, dp__disabled: controlBindings.disabled, dp__input_focus: focused || picker.isMenuOpen }"
            @input="picker.onInput" @keydown="picker.onKeypress" @paste="picker.onPaste"
            @focus="focused = true; picker.onFocus()" @blur="focused = false; picker.onBlur()" />
        </template>
        <template #input-icon><Icon name="calendar" class="dp__icon dp__input_icons" /></template>
      </Datepicker>
    </div>
  </BaseInput>
</template>
