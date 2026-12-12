<script setup lang="ts" generic="TRow extends object = Record<string, unknown>, TInput extends object = TRow, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, inject, nextTick, useId, ref, watch } from 'vue'
import { Button, IconButton } from '@southneuhof/loom-m3-vue'
import { formArrayContextKey } from '../../../forms/draft'
import { useRendererRegistry } from '../../../renderers/registry'
import { useFrameworkUiDefaults } from '../../../defaults/uiDefaults'
import { useFieldAttrs } from '../../inputs/useFieldAttrs'
import type { InlineArrayDisplayField, InlineArrayField, TableInputCoreProps } from './tableInput.types'
import BaseInput from '../../inputs/BaseInput.vue'
import Table from '../../core/Table.vue'
import Icon from '../../base/Icon.vue'
import ConfirmationDialog from '../ConfirmationDialog.vue'
import DialogForm from '../DialogForm.vue'

defineOptions({ inheritAttrs: false, loomForm: { field: true, context: true } })
const props = defineProps<TableInputCoreProps<TInput, TRow, TContext>>()
const modelValue = defineModel<TRow[]>()
const emit = defineEmits<{ 'validation:touch': [] }>()
const { fieldProps } = useFieldAttrs(props)
const arrayForm = inject(formArrayContextKey, undefined)
const renderers = useRendererRegistry('form')
const uiDefaults = useFrameworkUiDefaults()
const standaloneId = useId()
const arrayId = computed(() => props.field ? arrayForm?.id([props.field]) : undefined)
const addId = computed(() => `${arrayId.value ?? standaloneId}-add`)
const inline = computed(() => props.mode === 'inline')
const locked = computed(() => Boolean(props.disabled || inline.value && arrayForm?.disabled.value))
const rootError = computed(() => inline.value && arrayForm && props.field ? arrayForm.issue([props.field]) : props.error)
const rows = computed(() => modelValue.value ?? [])
const indices = computed(() => rows.value.map((_, index) => index))
const tableContext = computed(() => props.table && Object.hasOwn(props.table, 'context') ? props.table.context : props.context)
const formContext = computed(() => props.form && Object.hasOwn(props.form, 'context') ? props.form.context : props.context)
const rowKeys = ref<string[]>([])
let sequence = 0
const newKey = () => `${standaloneId}-${++sequence}`
watch(() => rows.value.length, (length) => {
  rowKeys.value = Array.from({ length }, (_, index) => rowKeys.value[index] ?? newKey())
}, { immediate: true, flush: 'sync' })
const read = Reflect.get
const path = (index: number, key: string) => [props.field ?? '', index, key]
const cellId = (index: number, key: string) => arrayForm?.id(path(index, key)) ?? `${standaloneId}-${path(index, key).join('.')}`
const cellError = (index: number, key: string) => arrayForm?.issue(path(index, key))

function updateRows(next: TRow[]) {
  if (locked.value) return
  modelValue.value = next
  emit('validation:touch')
}
function createRow(row: TRow) {
  updateRows([...rows.value, row])
  return row
}
function replaceRow(index: number, row: TRow) {
  updateRows(rows.value.map((current, position) => position === index ? row : current))
  return row
}
const deleteRow = (index: number) => updateRows(rows.value.filter((_, position) => position !== index))

function inlineFields(row: TRow, index: number) {
  if (props.mode !== 'inline') return []
  const fields = typeof props.fields === 'function' ? props.fields(row, index) : props.fields
  return Object.entries(fields).filter((entry): entry is [string, InlineArrayField<TRow>] => Boolean(entry[1] && entry[1].visible !== false))
}
function formatDisplayCell(row: TRow, index: number, key: string, cell: InlineArrayDisplayField<TRow>) {
  const value = cell.read ? cell.read(row, index) : read(row, key)
  return cell.format ? cell.format(value, row, index) : value == null || value === '' ? '-' : String(value)
}
async function focusRow(index: number) {
  await nextTick()
  const row = rows.value[index]
  const field = row && inlineFields(row, index).find(([, cell]) => cell.kind !== 'display')?.[0]
  const element = document.getElementById(field ? cellId(index, field) : addId.value)
  const selector = 'input,textarea,button,[role="combobox"]'
  const control = element?.matches(selector) ? element : element?.querySelector<HTMLElement>(selector) ?? element
  control?.focus()
}
function replaceInline(next: TRow[], order: readonly (number | null)[], changedIndex?: number) {
  if (locked.value) return
  rowKeys.value = order.map((index) => index === null ? newKey() : rowKeys.value[index] ?? newKey())
  if (props.field && arrayForm) arrayForm.update(props.field, next, order, changedIndex)
  else modelValue.value = next
}
function changeInlineRow(index: number, update: (row: TRow) => TRow) {
  replaceInline(rows.value.map((row, position) => position === index ? update(row) : row), indices.value, index)
}
const changeCell = (index: number, key: string, value: unknown) => changeInlineRow(index, (row) => ({ ...row, [key]: value }))

function addInline() {
  if (props.mode !== 'inline' || locked.value) return
  const index = rows.value.length
  replaceInline([...rows.value, props.createRow()], [...indices.value, null])
  void focusRow(index)
}
function reorderInline(order: number[], focusedIndex: number) {
  replaceInline(order.map((index) => rows.value[index]!), order)
  void focusRow(focusedIndex)
}
function removeInline(index: number) {
  if (locked.value) return
  reorderInline(indices.value.filter((position) => position !== index), Math.min(index, rows.value.length - 2))
}
function moveInline(index: number, direction: number) {
  const target = index + direction
  if (locked.value || !rows.value[target]) return
  const order = [...indices.value]
  order[target] = index
  order[index] = target
  reorderInline(order, target)
}
</script>

<template>
  <BaseInput :id="inline ? arrayId : undefined" v-bind="{ ...$attrs, ...fieldProps() }" group-label :disabled="locked" :error="rootError" v-slot="{ controlBindings }">
    <div v-if="inline" v-bind="controlBindings" role="group" :aria-labelledby="label ? `${controlBindings.id}-label` : undefined" :aria-label="label ? undefined : field" :aria-disabled="locked ? 'true' : undefined" tabindex="-1" class="flex flex-col gap-3" @focus.self="focusRow(0)">
      <article v-for="(row, index) in rows" :key="rowKey ? (typeof rowKey === 'function' ? rowKey(row) : String(read(row, rowKey))) : rowKeys[index]" :aria-label="`${label ?? field ?? 'Row'} ${index + 1}`" role="group" class="grid grid-cols-12 items-start gap-3 rounded-lg border border-outline-variant p-3">
        <div v-for="[key, cell] in inlineFields(row, index)" :key="key" class="col-span-12 min-w-0 md:col-span-4" :style="cell.span ? { gridColumn: `span ${cell.span} / span ${cell.span}` } : undefined">
          <slot :name="`cell:${key}`" :row="row" :index="index"
            :value="cell.kind === 'display' && cell.read ? cell.read(row, index) : read(row, key)"
            :touch="() => arrayForm?.touch(path(index, key))" :set-error="(message: string | undefined) => arrayForm?.setError(path(index, key), message)"
            :set-row="(value: TRow) => changeInlineRow(index, () => value)" :set-value="(value: unknown) => changeCell(index, key, value)"
            :error="cellError(index, key)" :disabled="locked" :id="cellId(index, key)">
            <div v-if="cell.kind === 'display'" class="flex flex-col gap-1">
              <span class="text-sm font-medium leading-5 text-on-surface-variant">{{ cell.label }}</span>
              <output
                :id="cellId(index, key)"
                class="flex min-h-10 items-center text-sm font-medium tabular-nums text-on-surface"
                :class="{
                  'justify-end text-right': cell.align === 'end',
                  'justify-center text-center': cell.align === 'center',
                }"
              >
                {{ formatDisplayCell(row, index, key, cell) }}
              </output>
            </div>
            <component v-else :is="typeof cell.renderer === 'string' ? renderers.require(cell.renderer) : cell.renderer"
              v-bind="cell.props" :id="cellId(index, key)" :label="cell.label" :required="cell.required"
              :disabled="locked || cell.props?.disabled === true" :model-value="read(row, key)" :error="cellError(index, key)"
              @update:model-value="changeCell(index, key, $event)" @validation:touch="arrayForm?.touch(path(index, key))"
              @validation:error="arrayForm?.setError(path(index, key), $event)" />
          </slot>
        </div>
        <div class="col-span-12 flex justify-end gap-1">
          <template v-if="reorderable">
            <IconButton v-for="direction in [-1, 1]" :key="direction" type="button" variant="standard"
              :ariaLabel="direction < 0 ? 'Move row up' : 'Move row down'" :disabled="locked || !rows[index + direction]" @click="moveInline(index, direction)">
              <Icon :name="direction < 0 ? 'arrow-up' : 'arrow-down'" size="base" />
            </IconButton>
          </template>
          <IconButton type="button" variant="standard" tone="error" ariaLabel="Delete row" :disabled="locked" @click="removeInline(index)">
            <Icon name="delete-bin" size="base" />
          </IconButton>
        </div>
      </article>
      <Button v-bind="{ id: addId }" type="button" variant="outlined" class="w-fit" :disabled="locked" @click="addInline">
        <template #leading><Icon name="add" size="base" /></template>
        {{ addLabel ?? uiDefaults.addRowLabel }}
      </Button>
    </div>
    <div v-else v-bind="controlBindings" role="group" :aria-labelledby="label ? `${controlBindings.id}-label` : undefined" :aria-label="label ? undefined : field" class="flex flex-col gap-4">
      <div v-if="!disabled && props.form" class="flex justify-end">
        <DialogForm v-bind="props.form" :context="formContext" :title="addLabel ?? uiDefaults.addRowLabel"
          :cancel-label="uiDefaults.cancelLabel" :submit="createRow">
          <template #trigger>
            <slot name="create-button" :control-bindings="{ ...controlBindings, id: addId }">
              <Button v-bind="{ ...controlBindings, id: addId }" type="button">
                <template #leading><Icon name="add" size="base" /></template>{{ addLabel ?? uiDefaults.addLabel }}
              </Button>
            </slot>
          </template>
        </DialogForm>
      </div>
      <Table v-if="props.table && !$slots.table" v-bind="props.table" :context="tableContext" :data="rows" :reorderable="reorderable && !disabled && Boolean(props.form)" :row-key="rowKey" @row-reorder="updateRows([...$event.rows])">
        <template v-if="!disabled && props.form" #row-actions="{ record, index }">
          <div class="flex items-center justify-end gap-1" aria-label="Row actions">
            <DialogForm v-bind="props.form" :context="formContext" :disabled="disabled" :initial-data="props.toDraft?.(record)" :title="uiDefaults.editRowLabel" :cancel-label="uiDefaults.cancelLabel" :submit="(payload) => replaceRow(index, payload)">
              <template #trigger>
                <IconButton type="button" variant="standard" ariaLabel="Edit row">
                  <Icon name="edit" />
                </IconButton>
              </template>
            </DialogForm>
            <ConfirmationDialog :on-confirm="() => deleteRow(index)">
              <template #trigger>
                <IconButton type="button" tone="error" variant="standard" ariaLabel="Delete row">
                  <Icon name="delete-bin" />
                </IconButton>
              </template>
            </ConfirmationDialog>
          </div>
        </template>
      </Table>
      <slot v-else-if="$slots.table" name="table" :data="rows" />
    </div>
  </BaseInput>
</template>
