import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import { z } from 'zod/v4'
import TableInput from '../form-inputs/TableInput.vue'
import { flush, mountCore } from '../../core/__tests__/harness'
import { defineForm } from '../../../forms/defineForm'
import { defineTable } from '../../../tables/defineTable'

const first = { id: 'one', name: 'First' }
const second = { id: 'two', name: 'Second' }
const rowSchema = z.object({ id: z.string(), name: z.string() })
const inputSchema = z.object({ id: z.string().default('generated'), label: z.string() }).transform(({ id, label }) => ({ id, name: label }))
const table = defineTable({ schema: rowSchema, columns: { name: {} } })
const form = defineForm({ schema: inputSchema, fields: { label: { renderer: 'text', initialValue: () => 'Draft row' } } })
const toDraft = (row: typeof first) => ({ id: row.id, label: row.name })

describe('TableInput surface', () => {
  it('renders rows and mutation controls through core components', () => {
    const view = mountCore(TableInput, { table, form, toDraft, modelValue: [first, second] })

    expect(view.text()).toContain('First')
    expect(view.text()).toContain('Second')
    expect(view.text()).toContain('Add')
    const addButton = view.all<HTMLButtonElement>('button').find((button) => button.textContent?.includes('Add'))
    expect(addButton?.hasAttribute('aria-labelledby')).toBe(false)
    expect(view.all('[aria-label="Edit row"]')).toHaveLength(2)
    expect(view.all('[aria-label="Delete row"]')).toHaveLength(2)
    expect(view.all('[aria-label="Row actions"]')).toHaveLength(2)
    expect(view.all('[aria-label="Row actions"]')[0].className).toContain('justify-end')
    expect(view.all('[aria-label="Row actions"]')[0].className).toContain('gap-1')
    expect(view.text()).not.toContain('DataCloneError')
    view.unmount()

    const labeled = mountCore(TableInput, { id: 'checklist-field', table, form, toDraft, addLabel: 'Add checklist item', modelValue: [] })
    const customAdd = labeled.all<HTMLButtonElement>('button').find((button) => button.textContent?.includes('Add checklist item'))
    expect(customAdd).not.toBeUndefined()
    expect(customAdd?.id).not.toBe('checklist-field')
    expect(labeled.find('[role="group"]')?.id).toBe('checklist-field')
    labeled.unmount()
  })

  it('uses the row form input factory for a new row', async () => {
    const view = mountCore(TableInput, { table, form, toDraft, modelValue: [] })
    const createButton = view.all('button').find((button) => button.textContent?.includes('Add'))

    createButton?.click()
    await flush()

    expect(document.body.querySelector<HTMLInputElement>('[role="dialog"] input')?.value).toBe('Draft row')
    view.unmount()
  })

  it('adds a row when the initial model is undefined', async () => {
    let emittedRows: unknown
    const view = mountCore(TableInput, {
      table,
      form,
      toDraft,
      modelValue: undefined,
      'onUpdate:modelValue': (rows: unknown) => { emittedRows = rows },
    })
    try {
      view.all('button').find((button) => button.textContent?.includes('Add'))?.click()
      await flush()
      document.body.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]')?.click()
      await flush(10)

      expect(emittedRows).toEqual([{ id: 'generated', name: 'Draft row' }])
    } finally {
      view.unmount()
    }
  })

  it('maps stored rows to form input and replaces rows with parsed output', async () => {
    let emittedRows: unknown
    const view = mountCore(TableInput, {
      table,
      form,
      toDraft,
      modelValue: [first, second],
      'onUpdate:modelValue': (rows: unknown) => { emittedRows = rows },
    })
    const editButton = view.all('button').find((button) => button.getAttribute('aria-label') === 'Edit row')

    editButton?.click()
    await flush()

    const label = document.body.querySelector<HTMLInputElement>('[role="dialog"] input')
    expect(label?.value).toBe('First')
    if (!label) throw new Error('Edit form input was not mounted.')
    label.value = 'Changed'
    label.dispatchEvent(new Event('input', { bubbles: true }))
    await flush()
    document.body.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]')?.click()
    await flush(10)

    expect(emittedRows).toEqual([{ id: 'one', name: 'Changed' }, second])
    expect((emittedRows as typeof first[])[0]).not.toBe(first)
    expect(first).toEqual({ id: 'one', name: 'First' })
    view.unmount()
  })

  it('hides mutation controls while disabled', () => {
    const view = mountCore(TableInput, {
      table,
      form,
      toDraft,
      modelValue: [first],
      disabled: true,
      reorderable: true,
      rowKey: 'id',
    })

    expect(view.text()).not.toContain('Add')
    expect(view.find('[aria-label="Edit row"]')).toBeNull()
    expect(view.find('[aria-label="Delete row"]')).toBeNull()
    view.unmount()
  })

  it('keeps read-only rows free of editor and reorder controls', () => {
    const view = mountCore(TableInput, { table, modelValue: [first] })

    expect(view.text()).toContain('First')
    expect(view.text()).not.toContain('Add')
    expect(view.find('[aria-label="Edit row"]')).toBeNull()
    expect(view.find('[aria-label="Delete row"]')).toBeNull()
    view.unmount()
  })

  it('preserves create-button and table customization slots', () => {
    const view = mountCore(
      TableInput,
      { table, form, toDraft, modelValue: [first] },
      {
        slots: {
          'create-button': () => h('span', { 'data-custom-create': '' }, 'Custom create'),
          table: ({ data }) => h('div', { 'data-custom-table': '' }, `${(data as unknown[]).length} custom row`),
        },
      },
    )

    expect(view.find('[data-custom-create]')?.textContent).toBe('Custom create')
    expect(view.find('[data-custom-table]')?.textContent).toBe('1 custom row')
    view.unmount()
  })
})
