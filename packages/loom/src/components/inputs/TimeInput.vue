<script setup lang="ts">
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { DialogTrigger, IconButton, TextField, TimePickerDialog } from '@southneuhof/loom-m3-vue'
import { computed, nextTick, ref, type PropType } from 'vue'
import Icon from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import { commonProps } from './commonprops'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'
import { datepickerTeleportProp, formatTimeString, serializeLocalDate } from './dateInput.utils'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  placeholder: String, locale: { type: String, default: 'en-US' }, defaultToCurrent: Boolean,
  teleport: datepickerTeleportProp, ...commonProps,
})
const emit = defineEmits<{ 'validation:touch': [] }>()
const modelValue = defineModel<string>()
const open = ref(false)
const time = computed(() => modelValue.value ? formatTimeString(modelValue.value) : undefined)
if (props.defaultToCurrent) modelValue.value = serializeLocalDate(new Date(), 'HH:mm:ss')

function updateOpen(value: boolean) {
  const closing = open.value && !value
  open.value = value
  if (closing) void nextTick(() => emit('validation:touch'))
}
function handleFocusOut(event: FocusEvent) {
  if (open.value || (event.currentTarget instanceof HTMLElement && event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) return
  emit('validation:touch')
}
</script>

<template>
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <div @focusout.stop="handleFocusOut">
      <TimePickerDialog :open="open" :model-value="time" :locale="locale" :teleport="teleport"
        @update:open="updateOpen" @update:model-value="modelValue = $event ?? ''">
        <template #trigger>
          <TextField v-bind="{ ...nativeAttrs($attrs, controlBindings), inputmode: 'none', 'aria-haspopup': controlBindings.disabled ? undefined : 'dialog', 'aria-expanded': open }"
            :variant="props.variant"
            :label="fieldLabel(label, required)" :model-value="time ?? ''" :placeholder="placeholder ?? 'Select time'"
            :supporting-text="helperMessage" :error-text="error" readonly
            @click="!controlBindings.disabled && updateOpen(true)"
            @keydown.enter.prevent="!controlBindings.disabled && updateOpen(true)"
            @keydown.space.prevent="!controlBindings.disabled && updateOpen(true)">
            <template #trailing>
              <DialogTrigger as-child>
                <IconButton variant="standard" size="sm" :disabled="controlBindings.disabled" ariaLabel="Choose time"><Icon name="time" /></IconButton>
              </DialogTrigger>
            </template>
          </TextField>
        </template>
      </TimePickerDialog>
    </div>
  </BaseInput>
</template>
