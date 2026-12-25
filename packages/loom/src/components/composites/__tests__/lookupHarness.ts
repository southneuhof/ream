import { z } from 'zod/v4'
import type { CollectionLoadContext, CollectionResult, Load, RecordIdentity, RecordLoadContext } from '../../../contracts'
import { createFrameworkQueryClient } from '../../../query/client'
import type { Source } from '../../../resources/define'
import { defineTable } from '../../../tables'
import { mountInput } from '../../inputs/__tests__/harness'
import LookupInput from '../form-inputs/LookupInput.vue'

export const optionSchema = z.object({ id: z.string(), name: z.string() })
export type Option = z.output<typeof optionSchema>
export const options: Option[] = [{ id: 'one', name: 'Option one' }, { id: 'two', name: 'Option two' }]
const table = defineTable({ schema: optionSchema, columns: { name: {} } })
let sequence = 0

export function mountLookup({
  model = null, queryClient = createFrameworkQueryClient({ retry: 0 }), open = false, ...props
}: Record<string, unknown> & {
  model?: unknown
  queryClient?: ReturnType<typeof createFrameworkQueryClient>
  open?: boolean
  loadDetail?: Load<RecordLoadContext & { id: RecordIdentity }, Option | undefined>
  source?: Source<CollectionLoadContext, CollectionResult<Option>>
  load?: Load<CollectionLoadContext, CollectionResult<Option>>
} = {}) {
  const view = mountInput(LookupInput, {
    model, queryClient, idPrefix: `lookup-${++sequence}`,
    props: { table, view: 'name', data: props.source || props.load ? undefined : options, ...props },
  })
  const trigger = view.host.querySelector<HTMLElement>('[data-lookup-trigger], [data-slot="lookup-trigger"]')!
  const input = () => trigger.tagName === 'INPUT' ? trigger as HTMLInputElement : trigger.querySelector<HTMLInputElement>('input')
  const triggerButton = () => view.host.querySelector<HTMLButtonElement>('[data-lookup-trigger-button]') ?? (trigger as HTMLButtonElement)
  const dialog = () => document.getElementById(triggerButton().getAttribute('aria-controls') ?? '') ?? document.querySelector<HTMLElement>('[role="dialog"]')
  if (open) triggerButton().click()
  return {
    ...view, dialog,
    open: () => triggerButton().click(),
    display: () => {
      const el = input()
      return el ? (el.value || el.placeholder) : trigger.textContent?.trim()
    },
    save: () => [...dialog()!.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Save'))!,
  }
}
