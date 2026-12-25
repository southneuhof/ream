<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import type { FieldVariant } from '@southneuhof/loom-m3-core'
import { Chip, ChipGroup } from '@southneuhof/loom-m3-vue'
import Icon, { type RemixIconName } from '../base/Icon.vue'
import TextInput from './TextInput.vue'
import { commonProps, type ValidationEvents } from './commonprops'
import { nativeAttrs } from './fieldAttrs'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  variant: { type: String as PropType<FieldVariant>, default: 'outlined' },
  prefix: { type: String, default: '' }, suffix: { type: String, default: '' }, icon: { type: String as PropType<RemixIconName>, default: undefined },
  placeholder: { type: String, default: '' }, separator: { type: String, default: ',' },
  validator: { type: Function, default: () => true },
  ...commonProps,
})
const emit = defineEmits<ValidationEvents>()
const modelValue = defineModel<string[]>()
const tags = computed(() => modelValue.value ?? [])
const inputValue = ref('')

watch(inputValue, (input) => {
  if (!props.separator || !input.endsWith(props.separator)) return
  const value = input.slice(0, -props.separator.length)
  if (!props.validator(value)) return
  if (!tags.value.includes(value)) modelValue.value = [...tags.value, value]
  inputValue.value = ''
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <TextInput v-bind="{ ...nativeAttrs($attrs), variant, prefix, suffix, icon, label, helperMessage, error, disabled, required }"
      :placeholder="placeholder || (label ? undefined : `Use ${separator} to separate items`)"
      :model-value="inputValue" @update:model-value="(value) => (inputValue = String(value))"
      @validation:touch="emit('validation:touch')" @validation:error="emit('validation:error', $event)" />
    <ChipGroup v-if="tags.length">
      <Chip v-for="(item, index) in tags" :key="item" variant="input" removable :disabled="props.disabled"
        @remove="modelValue = tags.filter((_, i) => i !== index)">
        {{ item }}<template #remove-icon><Icon name="close" size="sm" /></template>
      </Chip>
    </ChipGroup>
  </div>
</template>
