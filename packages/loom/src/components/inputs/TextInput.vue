<script setup lang="ts">
import { TextField } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { useConstrainedInput } from './numericInput'
import { useFieldAttrs } from './useFieldAttrs'
import Icon from '../base/Icon.vue'
import type { TextInputProps } from './textInput.types'

defineOptions({ inheritAttrs: false })

const props = defineProps<TextInputProps>()
const modelValue = defineModel<string | number | undefined>()
const emit = defineEmits<{
  (event: 'validation:touch'): void
  (event: 'validation:error', message: string | undefined): void
}>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const { text: inputValue, updateText, guard } = useConstrainedInput(
  modelValue,
  () => props.constraint?.length === 1 ? props.constraint[0] : undefined,
  (message) => emit('validation:error', message),
)
</script>

<template>
  <BaseInput
    v-bind="fieldProps()"
    @validation:touch="emit('validation:touch')"
  >
    <template #label v-if="$slots.label">
      <slot name="label"></slot>
    </template>
    <template #default="{ controlBindings: { disabled, required, ...controlBindings } }">
      <TextField
        v-bind="{ ...nativeAttrs(), ...controlBindings }"
        :model-value="inputValue"
        :type="props.type ?? 'text'"
        :error="Boolean(props.error) || controlBindings['aria-invalid'] === 'true' || controlBindings['aria-invalid'] === true"
        :disabled="disabled"
        :readonly="Boolean(props.readonly)"
        :required="required"
        :prefix="props.prefix || undefined"
        :suffix="props.suffix || undefined"
        :placeholder="props.placeholder"
        :name="props.name"
        :autocomplete="props.autocomplete"
        :max-length="props.maxlength != null ? Number(props.maxlength) : undefined"
        @update:model-value="updateText"
        @beforeinput="guard"
      >
        <template v-if="props.icon" #leading>
          <Icon :name="(props.icon as any)" />
        </template>
        <template v-if="$slots.action" #trailing>
          <slot name="action" />
        </template>
      </TextField>
    </template>
  </BaseInput>
</template>
