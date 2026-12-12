<script setup lang="ts">
import { z } from 'zod/v4'
import { defineForm } from '../../../forms/defineForm'
import { defineTable } from '../../../tables/defineTable'
import type { FormProps } from '../../../forms/props'
import DialogForm from '../DialogForm.vue'
import Form from '../../core/Form.vue'

const schema = z.object({ name: z.string() })
type Input = z.input<typeof schema>
type Output = z.output<typeof schema>
const formProps: FormProps<Input, Output, string> = {
  schema,
  fields: { name: { renderer: 'text' } },
  submit: async ({ name }) => name,
}

const options = [{ id: 'north', name: 'North' }]
const table = defineTable<(typeof options)[number]>({ columns: { name: { read: (record) => record.name } } })
const schemaTable = defineTable({
  schema: z.object({ id: z.string(), name: z.string() }),
  columns: { name: { read: (record) => record.name } },
})
const load = () => ({ data: options })
const relationProps = { table, pick: 'id', view: 'name' } as const
const region = z.enum(['north', 'south'])
const lookupForm = defineForm({
  schema: z.object({
    regionId: region,
    officeId: z.string().nullish(),
    teamId: z.string().nullish(),
    capacity: z.number(),
  }),
  fields: {
    regionId: { renderer: 'lookup', props: { ...relationProps, source: { key: 'regions', load } } },
    officeId: { renderer: 'lookup', props: { ...relationProps, load } },
    teamId: { renderer: 'lookup', props: { ...relationProps, table: schemaTable, data: [{ id: 'north', name: 'North' }] } },
    capacity: { renderer: 'number', props: { min: 0, max: 100, step: 1 } },
  },
  submit: async ({ regionId }) => regionId,
})

const schemaWithRegion = z.object({ region })
// @ts-expect-error A lookup needs a table.
defineForm({ schema: schemaWithRegion, fields: { region: { renderer: 'lookup', props: { data: options } } } })
// @ts-expect-error A lookup needs a data source.
defineForm({ schema: schemaWithRegion, fields: { region: { renderer: 'lookup', props: relationProps } } })
// @ts-expect-error A lookup rejects unknown props.
defineForm({ schema: schemaWithRegion, fields: { region: { renderer: 'lookup', props: { ...relationProps, data: options, unknown: true } } } })
// @ts-expect-error The table must be able to read the option records.
defineForm({ schema: schemaWithRegion, fields: { region: { renderer: 'lookup', props: { ...relationProps, data: [{ id: 'north' }] } } } })
</script>

<template>
  <!-- @vue-expect-error Form does not accept a nested form prop. -->
  <Form v-bind="formProps" :form="formProps" />
  <!-- @vue-expect-error DialogForm does not accept a nested form prop. -->
  <DialogForm v-bind="formProps" :form="formProps" title="Create user" />
  <Form v-bind="formProps">
    <template #actions="actions">{{ actions.postWriteError?.message }}</template>
  </Form>
  <DialogForm v-bind="formProps" title="Create user">
    <template #actions="actions">{{ actions.postWriteError?.message }}</template>
  </DialogForm>
  <DialogForm v-bind="lookupForm" title="Set capacity" />
</template>
