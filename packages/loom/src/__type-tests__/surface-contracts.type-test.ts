import { z } from 'zod'
import { defineDetail } from '../details'
import { defineForm } from '../forms/defineForm'
import { defineTable } from '../tables'

type Assert<T extends true> = T
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  active: z.boolean(),
})

const userForm = defineForm({
  schema: userSchema,
  fields: {
    name: { renderer: 'text', props: { placeholder: 'Name' } },
    active: ({ context }: { context: { editable: boolean } }) => ({
      renderer: 'switch',
      props: { disabled: !context.editable },
    }),
  },
  submitLabel: 'Save user',
  submittingLabel: 'Saving user',
  submit: async (output, { context }) => ({ id: output.id, editable: context.editable }),
})

const userTable = defineTable({
  schema: userSchema,
  columns: {
    name: { label: 'Name', sortable: true },
    summary: { read: (record) => `${record.name}:${record.active}` },
  },
})

const userDetail = defineDetail({
  schema: userSchema,
  fields: {
    name: { label: 'Name' },
    active: { label: 'Active' },
  },
})

type FormSubmitOutput = Parameters<typeof userForm.submit>[0]
type FormContext = Parameters<typeof userForm.submit>[1]['context']
export type FormChecks = [
  Assert<Equal<FormSubmitOutput, { id: string; name: string; active: boolean }>>,
  Assert<Equal<FormContext, { editable: boolean }>>,
  Assert<Equal<typeof userForm.submitLabel, string | undefined>>,
  Assert<Equal<typeof userForm.submittingLabel, string | undefined>>,
  Assert<Equal<typeof userTable.schema, typeof userSchema>>,
  Assert<Equal<typeof userDetail.schema, typeof userSchema>>,
]
