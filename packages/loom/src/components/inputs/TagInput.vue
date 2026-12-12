<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TextInput from './TextInput.vue'
import { commonProps } from './commonprops'
import type { PropType } from 'vue'
import { useFieldAttrs } from './useFieldAttrs'
import BaseInput from './BaseInput.vue'
import { Chip } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  prefix: { type: String, default: '' },
  suffix: { type: String, default: '' },
  icon: { type: String, default: '' },
  placeholder: { type: String, default: '' },
  constraint: { type: Array as PropType<Array<'number' | 'text'>>, default: ['text', 'number'] },
  separator: { type: String, default: ',' },
  validator: { type: Function, default: () => true },
  ...commonProps,
})

const modelValue = defineModel<string[]>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)

const tags = computed(() => modelValue.value ?? [])
const inputValue = ref('')

function removeTag(index: number) {
  modelValue.value = tags.value.filter((_, itemIndex) => itemIndex !== index)
}

watch(inputValue, (input) => {
  const separator = props.separator
  if (!separator || !input.endsWith(separator)) return
  const value = input.slice(0, -separator.length)
  if (!props.validator(value)) return
  if (!tags.value.includes(value)) modelValue.value = [...tags.value, value]
  inputValue.value = ''
})
</script>

<template>
  <BaseInput v-bind="fieldProps()" v-slot="{ controlBindings }">
    <div class="flex flex-col gap-4">
      <div class="flex flex-row flex-wrap gap-2">
        <template v-if="tags.length">
          <Chip v-for="(item, index) in tags" :key="item" variant="input" removable :disabled="props.disabled" @remove="removeTag(index)">
            {{ item }}
            <template #remove-icon><Icon name="close" size="sm" /></template>
          </Chip>
        </template>
        <div v-else class="h-[25px] max-h-[25px] min-h-[25px] text-muted">No items added yet</div>
      </div>
      <TextInput
        v-bind="{ ...nativeAttrs(), prefix, suffix, icon, constraint, ...controlBindings }"
        :placeholder="placeholder || `Use ${separator} to separate items`"
        :model-value="inputValue"
        @update:model-value="(value) => (inputValue = String(value))"
      />
    </div>
  </BaseInput>
</template>
