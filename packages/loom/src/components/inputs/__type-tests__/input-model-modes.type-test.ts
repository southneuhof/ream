import { z } from 'zod'
import '@southneuhof/loom/inputs/media'
import type { AssetValue } from '../../../assets/contracts'
import { defineForm } from '../../../forms/defineForm'
import type { FileInputModelValue } from '../fileInput.types'
import type { TextareaInputModelValue } from '../textInput.types'
import type { RadioInputModelValue } from '../selectInput.types'

type Equal<TLeft, TRight> = (<T>() => T extends TLeft ? 1 : 2) extends (<T>() => T extends TRight ? 1 : 2)
  ? (<T>() => T extends TRight ? 1 : 2) extends (<T>() => T extends TLeft ? 1 : 2) ? true : false
  : false
type Assert<T extends true> = T

type BooleanRadioData = Assert<Equal<RadioInputModelValue<{ data: readonly { id: boolean; name: string }[] }>, boolean>>
type BooleanRadioLoad = Assert<Equal<RadioInputModelValue<{ load: () => Promise<{ data: { code: boolean; label: string }[] }>; pick: 'code' }>, boolean>>

type TextareaNumberMode = Assert<Equal<TextareaInputModelValue<readonly ['number']>, number | undefined>>
type TextareaTextMode = Assert<Equal<TextareaInputModelValue<readonly ['text']>, string | undefined>>
type TextareaMixedFixedMode = Assert<Equal<TextareaInputModelValue<readonly ['number', 'text']>, string | undefined>>
type TextareaKnownTextPrefix = Assert<Equal<TextareaInputModelValue<readonly ['text', ...('number')[]]>, string | undefined>>
type TextareaDefaultMode = Assert<Equal<TextareaInputModelValue<undefined>, string | undefined>>
type TextareaDefaultConstraint = Assert<Equal<TextareaInputModelValue, string | undefined>>
type TextareaWidenedMode = Assert<Equal<TextareaInputModelValue<readonly ('number' | 'text')[]>, string | number | undefined>>
type TextareaUnionMode = Assert<Equal<TextareaInputModelValue<readonly ['number'] | readonly ['text']>, string | number | undefined>>
type TextareaOptionalNumberMode = Assert<Equal<TextareaInputModelValue<readonly ['number'] | undefined>, string | number | undefined>>

type AssetSingleMode = Assert<Equal<FileInputModelValue<'asset', false>, AssetValue | null>>
type AssetOmittedMode = Assert<Equal<FileInputModelValue, AssetValue | null>>
type AssetMultiMode = Assert<Equal<FileInputModelValue<'asset', true>, AssetValue[] | null>>
type AssetWidenedMode = Assert<Equal<FileInputModelValue<'asset', boolean>, AssetValue | AssetValue[] | null>>
type LocalSingleMode = Assert<Equal<FileInputModelValue<'file', false>, File | null>>
type LocalMultiMode = Assert<Equal<FileInputModelValue<'file', true>, File[] | null>>
type DynamicMode = Assert<Equal<FileInputModelValue<'asset' | 'file', false>, AssetValue | File | null>>

export const canvasDraft = defineForm({
  schema: z.object({
    stored: z.custom<AssetValue>().nullable(),
    local: z.instanceof(File).nullable(),
  }),
  fields: {
    stored: { renderer: 'canvas' },
    local: { renderer: 'canvas', props: { mode: 'file' } },
  },
})

const status = z.enum(['available', 'in_maintenance', 'retired'])
const data = [{ value: 'available', label: 'Available' }, { value: 'retired', label: 'Retired' }]
const props = { data, pick: 'value', view: 'label' } as const

defineForm({
  schema: z.object({ selectStatus: status, radioStatus: status }),
  fields: {
    selectStatus: { renderer: 'select', props },
    radioStatus: { renderer: 'radio', props },
  },
})

const statusSchema = z.object({ status })
// @ts-expect-error A string field rejects numeric options.
defineForm({ schema: statusSchema, fields: { status: { renderer: 'select', props: { data: [{ id: 1 }] } } } })
// @ts-expect-error A number field rejects string options.
defineForm({ schema: z.object({ status: z.number() }), fields: { status: { renderer: 'radio', props } } })
// @ts-expect-error A known option must be in the enum.
defineForm({ schema: statusSchema, fields: { status: { renderer: 'select', props: { data: [{ id: 'unknown' }] } } } })
// @ts-expect-error A multi-select requires an array field.
defineForm({ schema: statusSchema, fields: { status: { renderer: 'select', props: { ...props, multi: true } } } })
// @ts-expect-error A single select requires a scalar field.
defineForm({ schema: z.object({ status: z.array(status) }), fields: { status: { renderer: 'select', props: { ...props, multi: false } } } })
