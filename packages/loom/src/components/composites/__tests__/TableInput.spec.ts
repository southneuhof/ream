import { h, toRaw } from 'vue'
import { describe, expect, it } from 'vitest'
import { z } from 'zod/v4'
import TableInput from '../form-inputs/TableInput.vue'
import { flush, mountCore } from '../../core/__tests__/harness'
import { mountInput } from '../../inputs/__tests__/harness'
import { defineForm } from '../../../forms/defineForm'
import { defineTable } from '../../../tables'

const first = { id: 'one', name: 'First' }
const second = { id: 'two', name: 'Second' }
const rowSchema = z.object({ id: z.string(), name: z.string() })
const inputSchema = z.object({ id: z.string().default('generated'), label: z.string() }).transform(({ id, label }) => ({ id, name: label }))
const table = defineTable({ schema: rowSchema, columns: { name: {} } })
const form = defineForm({ schema: inputSchema, fields: { label: { renderer: 'text', initialValue: () => 'Draft row' } } })
const toDraft = (row: typeof first) => ({ id: row.id, label: row.name })

describe('TableInput', () => {
  it('adds default rows, edits rows without mutating originals, and hides controls when disabled or read-only', async () => {
    const view = mountInput(TableInput, { model: undefined as typeof first[] | undefined, props: { table, form, toDraft } })
    view.host.querySelector<HTMLButtonElement>('button')!.click()
    await flush()
    expect(document.querySelector<HTMLInputElement>('[role="dialog"] input')?.value).toBe('Draft row')
    document.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]')!.click()
    await flush(10)
    expect(view.model.value).toEqual([{ id: 'generated', name: 'Draft row' }])

    const editable = mountInput(TableInput, { model: [first, second], props: { table, form, toDraft, rowKey: 'id' } })
    await flush()
    editable.host.querySelectorAll<HTMLButtonElement>('[aria-label="Edit row"]')[0]!.click()
    await flush()
    const input = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    input.value = 'Changed first'
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'Changed first' }))
    await flush()
    document.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]')!.click()
    await flush(10)
    expect(editable.model.value).toEqual([{ id: 'one', name: 'Changed first' }, second])
    expect(toRaw(editable.model.value[0])).not.toBe(first)
    expect(first.name).toBe('First')

    editable.setProps({ disabled: true })
    await flush()
    expect(editable.host.querySelector('[aria-label="Edit row"]')).toBeNull()
    expect(editable.host.querySelector('[aria-label="Delete row"]')).toBeNull()

    const readOnly = mountCore(TableInput, { table, modelValue: [first] })
    expect(readOnly.text()).not.toContain('Add')
    expect(readOnly.find('[aria-label="Edit row"]')).toBeNull()
  })

  it('supports custom group id, addLabel, and create-button/table slots', () => {
    const labeled = mountCore(TableInput, {
      id: 'checklist-field', table, form, toDraft, addLabel: 'Add checklist item', modelValue: [],
    })
    expect(labeled.find('[role="group"]')?.id).toBe('checklist-field')
    expect(labeled.text()).toContain('Add checklist item')

    const slotted = mountCore(TableInput, { table, form, toDraft, modelValue: [first] }, {
      slots: {
        'add-action': () => h('span', { 'data-custom-create': '' }, 'Custom create'),
        table: ({ data }) => h('div', { 'data-custom-table': '' }, `${(data as unknown[]).length} custom row`),
      },
    })
    expect(slotted.find('[data-custom-create]')?.textContent).toBe('Custom create')
    expect(slotted.find('[data-custom-table]')?.textContent).toBe('1 custom row')
  })
})
