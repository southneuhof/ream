<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Button, Chip, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import { getOutsideInteractionSelectors } from '../../../utilities/outside-interaction'
import type { CollectionLoadContext } from '../../../contracts/load'
import type { QueryValues } from '../../../query/contracts'
import type { BaseInputControlBindings } from '../../../forms/contracts'
import type { CollectionResult } from '../../../contracts/results'
import { resourceOptionsKey } from '../../../query/keys'
import { useLoader } from '../../../query/loader'
import { sourceScope } from '../../../resources/source'
import { useCollectionQuery } from '../../../query/collectionRequest'
import type { LookupInputProps, LookupModelValue } from './lookupInput.types'
import { hasOptionSelection, optionParametersKey, sameOptionKeys, useOptionSelection } from '../../inputs/useOptionSource'
import { useFieldAttrs } from '../../inputs/useFieldAttrs'
import { useFrameworkUiDefaults } from '../../../defaults/uiDefaults'
import BaseInput from '../../inputs/BaseInput.vue'
import ConfirmationDialog from '../ConfirmationDialog.vue'
import Icon from '../../base/Icon.vue'
import LoadingState from '../../base/LoadingState.vue'
import SearchBox from '../../inputs/SearchBox.vue'
import Table from '../../core/Table.vue'
import { instanceIdentity } from '../../core/useCoreData'

defineOptions({ inheritAttrs: false, loomForm: { context: true } })
const props = withDefaults(defineProps<LookupInputProps<TRecord, TContext>>(), {
  searchParameters: () => ({}), pick: 'id', placeholder: 'Select',
})
defineSlots<{ trigger?(props: { controlBindings: BaseInputControlBindings }): unknown }>()
const model = defineModel<LookupModelValue<TRecord>>()
const emit = defineEmits<{ 'validation:touch': [] }>()
const uiDefaults = useFrameworkUiDefaults()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)

type Identity = string | number
type Selection = readonly (TRecord | Identity)[]
const committed = shallowRef<Selection>([])
const staged = shallowRef<Selection>(committed.value)
const hydrationError = ref<string>()
const dialogOpen = ref(false)
const query = ref<QueryValues>({ page: 1, pageSize: 5 })
const sourceRevision = ref(0)
const owner = instanceIdentity('lookup')
let detailController: AbortController | undefined

const isRecord = (value: TRecord | Identity): value is TRecord => typeof value === 'object'
const pickValue = (record: TRecord): unknown => Reflect.get(record, props.pick)
const identityOf = (value: TRecord | Identity, pick = props.pick): unknown => isRecord(value) ? Reflect.get(value, pick) : value
const viewKey = computed(() => props.view ?? Object.keys(props.table.columns)[0] ?? props.pick)
const viewValue = (record: TRecord) => Reflect.get(record, viewKey.value)
const tableContext = computed(() => Object.hasOwn(props.table, 'context') ? props.table.context : props.context)
const parameters = computed(() => sourceScope(props.source, props.searchParameters))
const request = useCollectionQuery(query, () => props.source?.querySchema, dialogOpen)
const source = useLoader<CollectionLoadContext, CollectionResult<TRecord>>({
  key: computed(() => resourceOptionsKey({
    resource: props.source?.key ?? owner, operation: props.source?.operation ?? String(sourceRevision.value),
    namespace: props.source ? undefined : props.namespace, searchParameters: parameters.value, query: request.query.value,
  })),
  context: computed(() => ({ query: request.query.value ?? {}, searchParameters: parameters.value })),
  load: computed(() => {
    const read = props.source
    return read ? context => read.load(context) : props.load
  }),
  enabled: () => dialogOpen.value && request.query.value !== undefined,
})
const rows = computed(() => props.data ? [...props.data] : source.data.value?.data ?? [])
const loadedMeta = computed(() => props.data ? undefined : source.data.value?.meta)
const loadPending = computed(() => request.pending.value || source.loading.value)
const loadError = computed(() => (request.error.value ?? source.error.value)?.message)
const retry = () => source.refresh().catch(() => undefined)
watch([() => props.load, () => props.data !== undefined], () => { sourceRevision.value++ })
watch(() => optionParametersKey(parameters.value), () => { query.value = { ...query.value, page: 1 } })

function readContext() {
  const data = props.data
  return {
    static: data !== undefined, pick: props.pick, multi: props.multi,
    keys: data ? data.map(pickValue) : [props.source?.key, props.source?.operation, props.load, props.namespace, props.loadDetail, optionParametersKey(parameters.value)],
  }
}
function selection(value = model.value): Selection {
  if (props.multi) return Array.isArray(value) ? value.filter(isRecord).map((record) => ({ ...record })) : []
  if (value == null || value === '' || Array.isArray(value)) return []
  return [isRecord(value) ? { ...value } : value]
}
const { setModelValue, watchSelection } = useOptionSelection({
  model, readContext,
  sameContext: (left, right) => left.static === right.static && left.pick === right.pick && left.multi === right.multi && sameOptionKeys(left.keys, right.keys),
  isStatic: (context) => context.static,
  identify(value, { pick }) {
    if (Array.isArray(value)) return ['array', ...value.map((item) => identityOf(item, pick))]
    return hasOptionSelection(value) && value != null ? [typeof value === 'object' ? 'record' : 'scalar', identityOf(value, pick)] : []
  },
  sameIdentity: sameOptionKeys,
})

function cancelDetail() {
  detailController?.abort()
}
function replace(next: Selection) {
  committed.value = staged.value = next
}
function currentId(next: Selection): Identity | undefined {
  const id: unknown = next[0] === undefined ? undefined : identityOf(next[0])
  return typeof id === 'string' || typeof id === 'number' ? id : undefined
}
function write(next: Selection) {
  setModelValue(props.multi ? next.filter(isRecord).map((record) => ({ ...record })) : currentId(next) ?? null)
}
function reconcileStatic(next: Selection, value: LookupModelValue<TRecord> | undefined): Selection {
  if (!hasOptionSelection(value)) return next
  const ids = new Set(props.data?.map(pickValue))
  const surviving = next.filter((item) => ids.has(identityOf(item)))
  if (surviving.length !== (Array.isArray(value) ? value.length : 1) || props.multi !== Array.isArray(value)) write(surviving)
  return surviving
}

async function hydrate(validate = false) {
  cancelDetail()
  hydrationError.value = undefined
  const { loadDetail } = props
  const current = committed.value[0]
  if (props.multi || !loadDetail || current === undefined || !validate && isRecord(current)) return
  const id = currentId(committed.value)
  if (id === undefined) return
  const controller = detailController = new AbortController()
  const { signal } = controller
  const original = committed.value
  try {
    const detail = await loadDetail({ id, searchParameters: { ...props.searchParameters }, signal })
    if (signal.aborted) return
    const matches = detail && Object.is(pickValue(detail), id)
    if (!matches && !validate) return
    const next = matches && detail ? [{ ...detail }] : []
    if (staged.value === original) staged.value = next
    committed.value = next
    if (!matches) write(next)
  } catch (error) {
    if (!signal.aborted) hydrationError.value = error instanceof Error ? error.message : String(error)
  }
}

watchSelection(({ change, initial, contextChanged, model: value }) => {
  if (contextChanged) {
    cancelDetail()
    hydrationError.value = undefined
  }
  if (change === 'stale') {
    if (!props.multi && props.loadDetail && currentId(committed.value) !== undefined) void hydrate(true)
    else {
      replace([])
      write([])
    }
  } else if (initial || change === 'model' || change === 'static') {
    const next = selection(value)
    const resolved = change === 'static' ? reconcileStatic(next, value) : next
    const previous = committed.value[0]
    replace(!props.multi && previous && isRecord(previous) && viewValue(previous) != null
      && typeof resolved[0] !== 'object' && Object.is(pickValue(previous), resolved[0]) ? [previous] : resolved)
    void hydrate()
  }
})

let reopened = false
watch(dialogOpen, (open) => {
  if (!open) {
    reopened = true
    cancelDetail()
    staged.value = committed.value
  } else if (reopened) void hydrate()
})
onBeforeUnmount(cancelDetail)

function toggle(record: TRecord) {
  if (props.disabled) return
  const id = pickValue(record)
  const remaining = staged.value.filter((item) => !Object.is(identityOf(item), id))
  staged.value = remaining.length < staged.value.length ? remaining : props.multi ? [...remaining, record] : [record]
}
function commit(next = staged.value) {
  if (props.disabled) return
  cancelDetail()
  replace(next)
  write(next)
  emit('validation:touch')
}
function remove(record: TRecord) {
  commit(committed.value.filter((item) => !Object.is(identityOf(item), pickValue(record))))
}

const stagedRecords = computed(() => staged.value.filter(isRecord))
const committedRecords = computed(() => committed.value.filter(isRecord))
const selectedIds = computed(() => staged.value.map((item) => identityOf(item)))
const displayValue = computed(() => {
  const labels = committedRecords.value.map(viewValue).filter((value) => value != null && value !== '').map(String)
  if (!labels.length) return committed.value.length ? `${committed.value.length} Selected` : props.placeholder
  return labels.length > 2 ? `${labels.slice(0, 2).join(', ')}, ${labels.length - 2} lainnya` : labels.join(', ')
})
</script>

<template>
  <BaseInput v-bind="fieldProps()" v-slot="{ controlBindings }">
    <div class="flex flex-row items-center gap-2">
      <Dialog v-model:open="dialogOpen" v-slot="{ close }">
        <DialogTrigger v-bind="controlBindings" data-slot="lookup-trigger" as-child>
          <slot v-if="$slots.trigger" name="trigger" :control-bindings="controlBindings" />
          <button v-else v-bind="{ ...nativeAttrs(), ...controlBindings }" type="button" data-slot="lookup-trigger" class="m3-state-layer flex max-w-fit cursor-pointer items-center justify-between gap-4 rounded-lg bg-surface-container-high px-4 py-2">
            <span class="min-w-max">{{ displayValue }}</span>
            <Icon name="arrow-right-up" />
          </button>
        </DialogTrigger>
        <DialogContent v-if="!disabled" show-close class="w-full min-w-0 max-w-6xl max-h-[95vh]" :preserve-outside-interaction="getOutsideInteractionSelectors()">
          <DialogHeader>
            <DialogTitle>Select record</DialogTitle>
            <DialogDescription>Choose a record from the list to fill this field.</DialogDescription>
          </DialogHeader>
          <div class="flex flex-col gap-4">
            <SearchBox :model-value="String(query.search ?? '')" class="w-full"
              @update:model-value="search => query = { ...query, page: 1, search: search || undefined }" />
            <p v-if="hydrationError" role="alert" class="text-sm text-error">{{ hydrationError }}</p>
            <LoadingState v-if="loadPending" label="Loading records…" />
            <div v-else-if="loadError" class="flex items-center gap-2 text-sm text-error">
              <p role="alert">{{ loadError }}</p>
              <Button type="button" variant="text" @click="retry">{{ uiDefaults.retryLabel }}</Button>
            </div>
            <div v-if="multi" class="flex flex-row flex-wrap items-center gap-2">
              <Chip v-for="item in stagedRecords" :key="String(pickValue(item))" variant="input" removable @remove="toggle(item)">
                {{ viewValue(item) }}
                <template #remove-icon><Icon size="xs" name="close" /></template>
              </Chip>
            </div>
            <Table v-if="!loadPending && !loadError" v-bind="table" :context="tableContext" :data="rows" :meta="loadedMeta"
              :query="query" :namespace="namespace" :page-size-options="[5, 10]"
              :default-page-size="5" pagination="always" @update:query="query = $event" @row-click="toggle">
              <template #row-prefix="{ record }">
                <button
                  type="button"
                  class="flex size-8 items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-primary"
                  :aria-label="String(viewValue(record) ?? pickValue(record))"
                  :aria-pressed="selectedIds.includes(pickValue(record))"
                  @click.stop="toggle(record)"
                >
                  <span
                    aria-hidden="true"
                    class="flex size-4 items-center justify-center border"
                    :class="[multi ? 'rounded-sm' : 'rounded-full', selectedIds.includes(pickValue(record)) ? 'border-primary text-primary' : 'border-outline']"
                  >
                    <Icon v-if="multi && selectedIds.includes(pickValue(record))" name="check" size="xs" />
                    <span v-else-if="selectedIds.includes(pickValue(record))" class="size-2 rounded-full bg-primary" />
                  </span>
                </button>
              </template>
            </Table>
            <div class="flex flex-row items-center justify-end gap-2">
              <Button type="button" :disabled="loadPending" @click="() => { commit(); close() }">
                <template #leading><Icon name="save" /></template>
                {{ uiDefaults.saveLabel }}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
    <Table v-if="multi && committedRecords.length" v-bind="table" :context="tableContext" :data="committedRecords" :pagination="false">
      <template v-if="!disabled" #row-actions="{ record }">
        <ConfirmationDialog :on-confirm="() => remove(record)">
          <template #trigger><IconButton variant="tonal" tone="error" ariaLabel="Remove selected record"><Icon name="delete-bin" /></IconButton></template>
        </ConfirmationDialog>
      </template>
    </Table>
  </BaseInput>
</template>
