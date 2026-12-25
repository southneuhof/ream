import { defineAsyncComponent, defineComponent, h, type AsyncComponentLoader, type Component } from 'vue'
import type { FormRendererCapabilities } from './registry'
import type DateInputComponent from '../components/inputs/DateInput.vue'
import FileInput from '../components/inputs/FileInput.vue'
import TextInput from '../components/inputs/TextInput.vue'

function formRenderer(load: AsyncComponentLoader, loomForm: FormRendererCapabilities) {
  return Object.assign(defineAsyncComponent(load), { loomForm })
}

const DateInput = defineAsyncComponent(() => import('../components/inputs/DateInput.vue'))
const DateTimeInput = defineComponent({
  name: 'LoomDateTimeInput',
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(DateInput, { withTimePicker: true, ...attrs }, slots)
  },
}) as unknown as typeof DateInputComponent

export const builtInFormRenderers = {
  text: TextInput,
  textarea: defineAsyncComponent(() => import('../components/inputs/TextareaInput.vue')),
  password: defineAsyncComponent(() => import('../components/inputs/PasswordInput.vue')),
  number: defineAsyncComponent(() => import('../components/inputs/NumberInput.vue')),
  select: defineAsyncComponent(() => import('../components/inputs/SelectInput.vue')),
  radio: defineAsyncComponent(() => import('../components/inputs/RadioGroupInput.vue')),
  date: DateInput,
  datetime: DateTimeInput,
  daterange: defineAsyncComponent(() => import('../components/inputs/DateRangeInput.vue')),
  time: defineAsyncComponent(() => import('../components/inputs/TimeInput.vue')),
  checkbox: defineAsyncComponent(() => import('../components/inputs/CheckboxInput.vue')),
  'checkbox-group': defineAsyncComponent(() => import('../components/inputs/CheckboxGroupInput.vue')),
  switch: defineAsyncComponent(() => import('../components/inputs/SwitchInput.vue')),
  file: FileInput,
  image: defineAsyncComponent(() => import('../components/inputs/ImageInput.vue')),
  tag: defineAsyncComponent(() => import('../components/inputs/TagInput.vue')),
  lookup: formRenderer(() => import('../components/composites/form-inputs/LookupInput.vue'), { context: true }),
  table: formRenderer(() => import('../components/composites/form-inputs/TableInput.vue'), { field: true, context: true }),
  separator: defineAsyncComponent(() => import('../components/composites/form-inputs/FormSeparator.vue')),
} satisfies Record<string, Component>
