<script setup lang="ts">
import type { PropType } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { Textarea } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { fieldControlAttrs, fieldLabel, nativeAttrs } from './fieldAttrs'
import { commonProps, type ValidationEvents } from './commonprops'

defineOptions({ inheritAttrs: false })
const props = defineProps({ variant: { type: String as PropType<FieldVariant>, default: 'outlined' }, placeholder: { type: String, default: '' }, rows: { type: Number, default: 3 }, ...commonProps })
defineSlots<{ trailing?: () => unknown }>()
const modelValue = defineModel<string | undefined>()
const emit = defineEmits<ValidationEvents>()
</script>

<template>
  <BaseInput v-bind="fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }" @validation:touch="emit('validation:touch')">
    <Textarea v-bind="nativeAttrs($attrs, controlBindings)" :variant="props.variant" :label="fieldLabel(props.label, props.required)" :model-value="modelValue ?? ''" :rows="rows"
      :placeholder="placeholder" :supporting-text="helperMessage" :error-text="error" @update:model-value="modelValue = $event">
      <template v-if="$slots.trailing" #trailing><slot name="trailing" /></template>
    </Textarea>
  </BaseInput>
</template>
