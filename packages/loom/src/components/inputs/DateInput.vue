<script setup lang="ts">
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { DatePicker } from '@southneuhof/loom-m3-vue'
import { computed, type PropType } from 'vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import BaseInput from './BaseInput.vue'
import TimeInput from './TimeInput.vue'
import { commonProps, type ValidationEvents } from './commonprops'
import { datepickerTeleportProp, parseLocalDate, serializeLocalDate } from './dateInput.utils'
import { fieldAttrs, fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  placeholder: String, locale: String, inline: Boolean, withTimePicker: Boolean, defaultToCurrent: Boolean,
  minDate: Object as PropType<Date>, teleport: datepickerTeleportProp, ...commonProps,
})
const emit = defineEmits<ValidationEvents>()
const modelValue = defineModel<string | null | undefined>()
const uiDefaults = useFrameworkUiDefaults()
const locale = computed(() => props.locale ?? uiDefaults.locale)
if (props.defaultToCurrent && !modelValue.value) {
  modelValue.value = serializeLocalDate(new Date(), props.withTimePicker ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd')
}
const modelDate = computed(() => parseLocalDate(modelValue.value))
const dateValue = computed(() => serializeLocalDate(modelDate.value))
const timeValue = computed(() => serializeLocalDate(modelDate.value, 'HH:mm:ss'))
const minimumDate = computed(() => serializeLocalDate(props.minDate))
const displayValue = computed(() => modelDate.value?.toLocaleDateString(locale.value, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))
const updateDate = (date: string | undefined) => { modelValue.value = date ? (props.withTimePicker ? `${date} ${timeValue.value ?? '00:00:00'}` : date) : null }
const updateTime = (time: string | undefined) => { if (dateValue.value && time) modelValue.value = `${dateValue.value} ${time}` }
</script>

<template>
  <BaseInput v-bind="inline ? fieldAttrs(props, $attrs) : fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <div class="grid gap-5" @focusout.stop>
      <DatePicker v-bind="{ ...(inline && label ? { 'aria-label': label } : {}), ...nativeAttrs($attrs, controlBindings) }"
        :variant="props.variant"
        :label="inline ? undefined : fieldLabel(label, required)"
        :supporting-text="inline ? undefined : helperMessage" :error-text="inline ? undefined : error" :error="inline && Boolean(error)"
        :model-value="dateValue" :mode="inline ? 'inline' : 'docked'" :confirm-docked="false" :locale="locale"
        :placeholder="placeholder" :min-value="minimumDate" :display-value="displayValue" :teleport="teleport"
        @update:model-value="updateDate" @invalid="emit('validation:error', $event ? 'Enter a valid date.' : undefined)" @blur="emit('validation:touch')" />
      <TimeInput v-if="withTimePicker && dateValue" :variant="props.variant" :model-value="timeValue" :disabled="controlBindings.disabled"
        :locale="locale" :teleport="teleport" label="Time" @update:model-value="updateTime" @validation:touch="emit('validation:touch')" />
    </div>
  </BaseInput>
</template>
