<script setup lang="ts">
import { TextField } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import BaseInput from './BaseInput.vue'
import type { ValidationEvents } from './commonprops'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'
import type { TextInputProps } from './textInput.types'

defineOptions({ inheritAttrs: false })
const props = defineProps<TextInputProps>()
defineSlots<{ label?: () => unknown; trailing?: () => unknown }>()
const modelValue = defineModel<string | undefined>()
const emit = defineEmits<ValidationEvents>()
</script>

<template>
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)" @validation:touch="emit('validation:touch')">
    <template v-if="$slots.label" #label><slot name="label" /></template>
    <template #default="{ controlBindings }">
      <TextField v-bind="nativeAttrs($attrs, controlBindings)" :variant="props.variant ?? 'outlined'" :label="$slots.label ? undefined : fieldLabel(props.label, props.required)"
        :model-value="modelValue ?? ''" :type="props.type ?? 'text'"
        :supporting-text="props.helperMessage" :error-text="props.error"
        :readonly="Boolean(props.readonly)" :prefix="props.prefix || undefined" :suffix="props.suffix || undefined"
        :placeholder="props.placeholder" :name="props.name" :autocomplete="props.autocomplete"
        :max-length="props.maxlength != null ? Number(props.maxlength) : undefined" @update:model-value="modelValue = $event">
        <template v-if="props.icon" #leading><Icon :name="props.icon" /></template>
        <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
      </TextField>
    </template>
  </BaseInput>
</template>
