<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Button, Chip, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton, TextField } from '@southneuhof/loom-m3-vue'
import { getOutsideInteractionSelectors } from '../../../utilities/outside-interaction'
import type { CollectionQuery, CollectionResult } from '../../../contracts'
import type { QueryValues } from '../../../query/client'
import type { BaseInputControlBindings } from '../../../forms/contracts'
import type { LookupInputProps, LookupModelValue } from './lookupInput.types'
import { hasOptionSelection, optionParametersKey, useOptionRequest, useOptionSelection } from '../../inputs/useOptionSource'
import { fieldAttrs, fieldControlAttrs, fieldLabel, nativeAttrs } from '../../inputs/fieldAttrs'
import { useFrameworkUiDefaults } from '../../../defaults/uiDefaults'
import BaseInput from '../../inputs/BaseInput.vue'
import ConfirmationDialog from '../ConfirmationDialog.vue'
import Icon from '../../base/Icon.vue'
import LoadingState from '../../base/LoadingState.vue'
import SearchBox from '../../inputs/SearchBox.vue'
import Table from '../../core/Table.vue'
import { instanceIdentity } from '../../core/useCoreData'

defineOptions({ inheritAttrs: false, loomForm: { context: true } })
const props = withDefaults(defineProps<LookupInputProps<TRecord, TContext>>(), { variant: 'outlined', searchParameters: () => ({}), pick: 'id', placeholder: 'Select' })
defineSlots<{ trigger?(props: { controlBindings: BaseInputControlBindings }): unknown }>()
const model = defineModel<LookupModelValue<TRecord>>()
const emit = defineEmits<{ 'validation:touch': [] }>()
const uiDefaults = useFrameworkUiDefaults()

type Identity = string | number
type Selection = readonly (TRecord | Identity)[]
const committed = shallowRef<Selection>([])
const staged = shallowRef<Selection>([])
const hydrationError = ref<string>()
const dialogOpen = ref(false)
const query = ref<QueryValues>({ page: 1, pageSize: 5 })
const sourceRevision = ref(0)
const owner = instanceIdentity('lookup')
let detailController: AbortController | undefined

const isRecord = (v: TRecord | Identity): v is TRecord => typeof v === 'object'
const pickValue = (r: TRecord): unknown => Reflect.get(r, props.pick)
const identityOf = (v: TRecord | Identity, pick = props.pick): unknown => isRecord(v) ? Reflect.get(v, pick) : v
const viewKey = computed(() => props.view ?? Object.keys(props.table.columns)[0] ?? props.pick)
const viewValue = (r: TRecord) => Reflect.get(r, viewKey.value)
const tableContext = computed(() => Object.hasOwn(props.table, 'context') ? props.table.context : props.context)
const source = useOptionRequest<CollectionQuery, CollectionResult<TRecord>>(props, {
  resource: () => owner, operation: () => String(sourceRevision.value), query, enabled: dialogOpen,
})
const parametersKey = computed(() => optionParametersKey(source.parameters.value))
const staticIds = computed(() => props.data?.map(pickValue))
const rows = computed(() => props.data ? [...props.data] : source.data.value?.data ?? [])
const loadedMeta = computed(() => props.data ? undefined : source.data.value?.meta)
const loadError = computed(() => source.error.value?.message)
watch([() => props.load, () => props.data !== undefined], () => { sourceRevision.value++ })
watch(parametersKey, () => { query.value = { ...query.value, page: 1 } })

const copyRecords = (items: Selection) => items.filter(isRecord).map((r) => ({ ...r }))
const currentId = (items: Selection): Identity | undefined => {
  const id = items[0] === undefined ? undefined : identityOf(items[0])
  return typeof id === 'string' || typeof id === 'number' ? id : undefined
}
const cancelDetail = () => detailController?.abort()
const replace = (next: Selection) => { committed.value = staged.value = next }
const { setModelValue, watchSelection } = useOptionSelection(model, () => ({
  static: staticIds.value !== undefined,
  pick: props.pick,
  keys: [props.multi, ...(staticIds.value ?? [props.source?.key, props.source?.operation, props.load, props.namespace, props.loadDetail, parametersKey.value])],
}), (value, { pick }) => Array.isArray(value)
  ? ['array', ...value.map((item) => identityOf(item, pick))]
  : hasOptionSelection(value) && value != null ? [typeof value === 'object' ? 'record' : 'scalar', identityOf(value, pick)] : [])
const write = (next: Selection) => setModelValue(props.multi ? copyRecords(next) : currentId(next) ?? null)

async function hydrate(validate = false) {
  cancelDetail(); hydrationError.value = undefined
  const original = committed.value
  const id = !props.multi && props.loadDetail && (validate || typeof original[0] !== 'object') ? currentId(original) : undefined
  if (id === undefined) return
  const { signal } = detailController = new AbortController()
  try {
    const detail = await props.loadDetail!({ id, searchParameters: { ...props.searchParameters }, signal })
    if (signal.aborted) return
    const matches = Boolean(detail && Object.is(pickValue(detail), id))
    if (!matches && !validate) return
    const next = matches && detail ? [{ ...detail }] : []
    if (staged.value === original) staged.value = next
    committed.value = next
    if (!matches) write(next)
  } catch (error) { if (!signal.aborted) hydrationError.value = error instanceof Error ? error.message : String(error) }
}

watchSelection(({ change, initial, contextChanged, model: value }) => {
  if (contextChanged) { cancelDetail(); hydrationError.value = undefined }
  if (change === 'stale') {
    if (!props.multi && props.loadDetail && currentId(committed.value) !== undefined) void hydrate(true)
    else { replace([]); write([]) }
  } else if (initial || change === 'model' || change === 'static') {
    let resolved: Selection = props.multi
      ? (Array.isArray(value) ? copyRecords(value) : [])
      : (value == null || value === '' || Array.isArray(value) ? [] : [isRecord(value) ? { ...value } : value])
    if (change === 'static' && hasOptionSelection(value)) {
      const ids = new Set(staticIds.value)
      const surviving = resolved.filter((item) => ids.has(identityOf(item)))
      if (surviving.length !== (Array.isArray(value) ? value.length : 1) || props.multi !== Array.isArray(value)) write(surviving)
      resolved = surviving
    }
    const previous = committed.value[0]
    replace(!props.multi && previous && isRecord(previous) && viewValue(previous) != null && typeof resolved[0] !== 'object' && Object.is(pickValue(previous), resolved[0]) ? [previous] : resolved)
    void hydrate()
  }
})

let reopened = false
watch(dialogOpen, (open) => {
  if (!open) { reopened = true; cancelDetail(); staged.value = committed.value }
  else if (reopened) void hydrate()
})
onBeforeUnmount(cancelDetail)

function toggle(record: TRecord) {
  if (props.disabled) return
  const remaining = staged.value.filter((item) => !Object.is(identityOf(item), pickValue(record)))
  staged.value = remaining.length < staged.value.length ? remaining : props.multi ? [...remaining, record] : [record]
}
function commit(next = staged.value) { if (!props.disabled) { cancelDetail(); replace(next); write(next); emit('validation:touch') } }

const stagedRecords = computed(() => staged.value.filter(isRecord))
const committedRecords = computed(() => committed.value.filter(isRecord))
const selectedIds = computed(() => new Set(staged.value.map((item) => identityOf(item))))
const selectedText = computed(() => {
  const labels = committedRecords.value.map(viewValue).filter((v) => v != null && v !== '').map(String)
  if (!labels.length) return committed.value.length ? `${committed.value.length} Selected` : ''
  return labels.length > 2 ? `${labels.slice(0, 2).join(', ')}, +${labels.length - 2} more` : labels.join(', ')
})
const openDialog = () => { if (!props.disabled) dialogOpen.value = true }
</script>

<template>
  <BaseInput v-bind="$slots.trigger ? fieldAttrs(props, $attrs) : fieldControlAttrs(props, $attrs)" v-slot="{ controlBindings }">
    <div class="w-full min-w-0">
      <Dialog v-model:open="dialogOpen" v-slot="{ close }">
        <DialogTrigger v-if="$slots.trigger" v-bind="controlBindings" data-slot="lookup-trigger" as-child>
          <slot name="trigger" :control-bindings="controlBindings" />
        </DialogTrigger>
        <TextField v-else v-bind="{ ...nativeAttrs($attrs, controlBindings), inputmode: 'none', 'aria-haspopup': controlBindings.disabled ? undefined : 'dialog', 'aria-expanded': dialogOpen }"
          :variant="props.variant" :label="fieldLabel(props.label, props.required)" :model-value="selectedText"
          :placeholder="props.label ? undefined : props.placeholder" :supporting-text="props.helperMessage" :error-text="props.error" readonly
          data-lookup-trigger @click="openDialog" @keydown.enter.prevent="openDialog" @keydown.space.prevent="openDialog">
          <template #trailing>
            <DialogTrigger as-child>
              <IconButton type="button" variant="standard" size="sm" :disabled="controlBindings.disabled" ariaLabel="Select record" data-lookup-trigger-button>
                <Icon name="arrow-right-up" />
              </IconButton>
            </DialogTrigger>
          </template>
        </TextField>
        <DialogContent v-if="!disabled" show-close class="w-full min-w-0 max-w-6xl max-h-[95vh]" :preserve-outside-interaction="getOutsideInteractionSelectors()">
          <DialogHeader><DialogTitle>Select record</DialogTitle><DialogDescription>Choose a record from the list to fill this field.</DialogDescription></DialogHeader>
          <div class="flex flex-col gap-4">
            <SearchBox :model-value="String(query.search ?? '')" class="w-full" @update:model-value="(search) => query = { ...query, page: 1, search: search || undefined }" />
            <p v-if="hydrationError" role="alert" class="text-sm text-error">{{ hydrationError }}</p>
            <LoadingState v-if="source.loading.value" label="Loading records…" />
            <div v-else-if="loadError" class="flex items-center gap-2 text-sm text-error">
              <p role="alert">{{ loadError }}</p>
              <Button type="button" variant="text" @click="source.refresh().catch(() => undefined)">{{ uiDefaults.retryLabel }}</Button>
            </div>
            <div v-if="multi" class="flex flex-row flex-wrap items-center gap-2">
              <Chip v-for="item in stagedRecords" :key="String(pickValue(item))" variant="input" removable @remove="toggle(item)">
                {{ viewValue(item) }}<template #remove-icon><Icon size="xs" name="close" /></template>
              </Chip>
            </div>
            <Table v-if="!source.loading.value && !loadError" v-bind="table" :context="tableContext" :data="rows" :meta="loadedMeta"
              :query="query" :namespace="namespace" :page-size-options="[5, 10]" :default-page-size="5" pagination="always" @update:query="query = $event" @row-click="toggle">
              <template #row-prefix="{ record }">
                <button type="button" class="m3-focus-ring flex size-8 items-center justify-center rounded"
                  :aria-label="String(viewValue(record) ?? pickValue(record))" :aria-pressed="selectedIds.has(pickValue(record))" @click.stop="toggle(record)">
                  <span aria-hidden="true" class="flex size-4 items-center justify-center border"
                    :class="[multi ? 'rounded-sm' : 'rounded-full', selectedIds.has(pickValue(record)) ? 'border-primary text-primary' : 'border-outline']">
                    <template v-if="selectedIds.has(pickValue(record))"><Icon v-if="multi" name="check" size="xs" /><span v-else class="size-2 rounded-full bg-primary" /></template>
                  </span>
                </button>
              </template>
            </Table>
            <div class="flex flex-row items-center justify-end gap-2">
              <Button type="button" :disabled="source.loading.value" @click="commit(); close()"><template #leading><Icon name="save" /></template>{{ uiDefaults.saveLabel }}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
    <Table v-if="multi && committedRecords.length" v-bind="table" :context="tableContext" :data="committedRecords" :pagination="false">
      <template v-if="!disabled" #row-actions="{ record }">
        <ConfirmationDialog :on-confirm="() => commit(committed.filter((item) => !Object.is(identityOf(item), pickValue(record))))">
          <template #trigger><IconButton variant="tonal" tone="error" ariaLabel="Remove selected record"><Icon name="delete-bin" /></IconButton></template>
        </ConfirmationDialog>
      </template>
    </Table>
  </BaseInput>
</template>
