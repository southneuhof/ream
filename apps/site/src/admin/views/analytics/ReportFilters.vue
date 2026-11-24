<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { AcquisitionReport, AcquisitionReportQuery, SearchReport } from '@carta/contracts'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Popover from '@southneuhof/loom/components/base/Popover.vue'
import DateRangeInput from '@southneuhof/loom/components/inputs/DateRangeInput.vue'
import SelectInput from '@southneuhof/loom/components/inputs/SelectInput.vue'
import type { SelectModelValue } from '@southneuhof/loom/components/inputs/selectInput.types'
import { channelLabel, formLabels } from './report'

const props = defineProps<{
  filters: AcquisitionReportQuery
  directory?: Pick<SearchReport, 'period' | 'locales' | 'pageOptions'>
  channelOptions?: AcquisitionReport['channelOptions']
  change: (input: AcquisitionReportQuery) => string | undefined
}>()
const emit = defineEmits<{ reset: [] }>()

const current = ref<AcquisitionReportQuery>(props.filters)
const dateError = ref('')
const displayedRange = ref<string[]>()
const canReset = computed(() => dateError.value || Object.values(props.filters).some(Boolean))
const isAcquisition = computed(() => props.channelOptions !== undefined)
const moreCount = computed(() => [
  current.value.locale,
  isAcquisition.value && (current.value.pageId || current.value.pageUrl),
  isAcquisition.value && current.value.form,
].filter(Boolean).length)
const dateRange = computed(() => {
  const start = props.filters.startDate ?? props.directory?.period.startDate
  const end = props.filters.endDate ?? props.directory?.period.endDate
  return start && end ? [start + 'T00:00:00', end + 'T00:00:00'] : undefined
})
watch(dateRange, value => {
  displayedRange.value = value
  dateError.value = ''
}, { immediate: true })
const selectedPage = computed(() => {
  const { pageId, pageUrl } = current.value
  return pageId ? 'id:' + pageId : pageUrl ? 'url:' + pageUrl : ''
})

const pages = computed(() => {
  const options = new Map<string, { id: string; name: string; path: string }>()
  for (const page of props.directory?.pageOptions ?? []) {
    if (!page.id || (current.value.locale && page.locale !== current.value.locale)) continue
    const id = 'id:' + page.id
    if (!options.has(id)) options.set(id, { id, name: page.title ?? page.url, path: page.editorPath ?? page.url })
  }
  const selected = selectedPage.value
  if (selected && !options.has(selected)) {
    options.set(selected, { id: selected, name: selected.slice(selected.indexOf(':') + 1), path: '' })
  }
  const counts = new Map<string, number>()
  for (const { name } of options.values()) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [
    { id: '', name: 'All pages' },
    ...[...options.values()].map(({ id, name, path }) => ({
      id, name: (counts.get(name) ?? 0) > 1 ? `${name} · ${path}` : name,
    })).sort((left, right) => left.name.localeCompare(right.name)),
  ]
})
const channels = computed(() => {
  const values = new Set((props.channelOptions ?? []).map(channel => channel ?? '(not set)'))
  if (current.value.channel) values.add(current.value.channel)
  return [
    { id: '', name: 'All channels' },
    ...[...values].map(id => ({ id, name: channelLabel(id) })).sort((left, right) => left.name.localeCompare(right.name)),
  ]
})
const locales = computed(() => {
  const values = (props.directory?.locales ?? []).map(({ name, label }) => ({ id: name, name: label }))
  const selected = current.value.locale
  if (selected && !values.some(locale => locale.id === selected)) values.push({ id: selected, name: selected })
  return [{ id: '', name: 'All languages' }, ...values]
})
const outcomes = [{ id: '', name: 'All forms' }, ...Object.entries(formLabels).map(([id, name]) => ({ id, name }))]

watch(() => props.filters, filters => { current.value = filters })

function update(patch: AcquisitionReportQuery) {
  const query = { ...current.value, ...patch }
  const error = props.change(query)
  if (!error) current.value = query
  return error
}

async function changeDateRange(value: string[] | undefined) {
  const [startDate, endDate] = value ?? []
  if (startDate && endDate) {
    const selected = [startDate + 'T00:00:00', endDate + 'T00:00:00']
    if (dateRange.value?.[0] === selected[0] && dateRange.value?.[1] === selected[1]) return
    dateError.value = update({ startDate, endDate }) ?? ''
    if (dateError.value) displayedRange.value = selected
    return
  }
  if (startDate || endDate || !dateRange.value) return
  displayedRange.value = undefined
  dateError.value = update({ startDate: undefined, endDate: undefined }) ?? ''
  await nextTick()
  displayedRange.value = dateRange.value
}

function selectedString(value: SelectModelValue | undefined) {
  return typeof value === 'string' && value ? value : undefined
}

function changeLanguage(value: SelectModelValue | undefined) {
  const locale = selectedString(value)
  const { pageId, pageUrl } = current.value
  const keep = !locale || props.directory?.pageOptions.some(page => page.id === pageId && page.locale === locale)
  update({ locale, pageId: keep ? pageId : undefined, pageUrl: keep ? pageUrl : undefined })
}

function changePage(value: SelectModelValue | undefined) {
  const page = selectedString(value)
  update({
    pageId: page?.startsWith('id:') ? page.slice(3) : undefined,
    pageUrl: page?.startsWith('url:') ? page.slice(4) : undefined,
  })
}

function changeOutcome(value: SelectModelValue | undefined) {
  switch (value) {
    case 'contact':
    case 'project-inquiry':
    case 'document-request':
      update({ form: value })
      break
    default:
      update({ form: undefined })
  }
}

function reset() {
  dateError.value = ''
  displayedRange.value = dateRange.value
  emit('reset')
}
</script>

<template>
  <section aria-label="Report filters" class="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
    <DateRangeInput
      class="report-range w-72 max-w-full gap-0"
      label="Date range"
      placeholder="Date range"
      locale="en-GB"
      format="dd MMM yyyy"
      auto-apply
      :with-time-picker="false"
      :model-value="displayedRange"
      :error="dateError"
      @update:model-value="changeDateRange"
    />
    <div class="w-40 min-w-0" role="group" :aria-label="isAcquisition ? 'Channel' : 'Page'">
      <SelectInput
        v-if="isAcquisition"
        placeholder="All channels"
        :clearable="false"
        :searchable="false"
        :model-value="current.channel"
        :data="channels"
        @update:model-value="update({ channel: selectedString($event) })"
      />
      <SelectInput
        v-else
        placeholder="All pages"
        :clearable="false"
        :model-value="selectedPage"
        :data="pages"
        @update:model-value="changePage"
      />
    </div>
    <Popover side="bottom" align="end">
      <template #trigger>
        <Button
          type="button"
          kind="icon"
          :variant="moreCount ? 'tonal' : 'standard'"
          :aria-label="moreCount ? `More filters (${moreCount} active)` : 'More filters'"
          title="More filters"
        >
          <template #icon><Icon name="filter-3" /></template>
        </Button>
      </template>
      <template #content="{ setOpen }">
        <div class="grid w-64 gap-3" role="group" aria-label="More filters">
          <SelectInput
            label="Language"
            placeholder="All languages"
            :clearable="false"
            :searchable="false"
            :model-value="current.locale"
            :data="locales"
            @update:model-value="changeLanguage"
          />
          <template v-if="isAcquisition">
            <SelectInput
              label="Page"
              placeholder="All pages"
              :clearable="false"
              :model-value="selectedPage"
              :data="pages"
              @update:model-value="changePage"
            />
            <SelectInput
              label="Outcome"
              placeholder="All forms"
              :clearable="false"
              :searchable="false"
              :model-value="current.form"
              :data="outcomes"
              @update:model-value="changeOutcome"
            />
          </template>
          <Button v-if="canReset" type="button" variant="text" class="justify-self-start" @click="reset(); setOpen(false)">Reset filters</Button>
        </div>
      </template>
    </Popover>
  </section>
</template>


<style scoped>
.report-range :deep(label) {
  @apply sr-only;
}

.report-range :deep(.dp__input) {
  @apply h-10 truncate rounded-lg border-outline/25 bg-transparent pe-9 ps-11 text-sm text-on-surface;
}

.report-range :deep(.dp__input_icon) {
  @apply start-3;
}

.report-range :deep(.dp__input_icon .dp__input_icons) {
  @apply size-[18px] p-0;
}
</style>
