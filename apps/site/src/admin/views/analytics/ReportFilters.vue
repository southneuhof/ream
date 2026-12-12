<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { AcquisitionReport, AcquisitionReportQuery, SearchReport } from '@carta/contracts'
import { Button, DateRangePicker, IconButton, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'
import { Icon, SelectInput } from '@southneuhof/loom'
import { channelLabel, formLabels } from './report'

const props = defineProps<{
  filters: AcquisitionReportQuery
  directory?: Pick<SearchReport, 'period' | 'locales' | 'pageOptions'>
  channelOptions?: AcquisitionReport['channelOptions']
  change: (input: AcquisitionReportQuery) => string | undefined
}>()
const emit = defineEmits<{ reset: [] }>()

const open = ref(false)
const current = ref<AcquisitionReportQuery>(props.filters)
const dateError = ref('')
const displayedRange = ref<[string, string]>()
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const dateText = computed(() => displayedRange.value?.map(day => dateFormat.format(new Date(day))).join(' - '))
const canReset = computed(() => dateError.value || Object.values(props.filters).some(Boolean))
const isAcquisition = computed(() => props.channelOptions !== undefined)
const moreCount = computed(() => [
  current.value.locale,
  isAcquisition.value && (current.value.pageId || current.value.pageUrl),
  isAcquisition.value && current.value.form,
].filter(Boolean).length)
const dateRange = computed<[string, string] | undefined>(() => {
  const start = props.filters.startDate ?? props.directory?.period.startDate
  const end = props.filters.endDate ?? props.directory?.period.endDate
  return start && end ? [start, end] : undefined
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
  return [...options.values()].map(({ id, name, path }) => ({
    id, name: (counts.get(name) ?? 0) > 1 ? `${name} · ${path}` : name,
  })).sort((left, right) => left.name.localeCompare(right.name))
})
const channels = computed(() => {
  const values = new Set((props.channelOptions ?? []).map(channel => channel ?? '(not set)'))
  if (current.value.channel) values.add(current.value.channel)
  return [...values].map(id => ({ id, name: channelLabel(id) })).sort((left, right) => left.name.localeCompare(right.name))
})
const locales = computed(() => {
  const values = (props.directory?.locales ?? []).map(({ name, label }) => ({ id: name, name: label }))
  const selected = current.value.locale
  if (selected && !values.some(locale => locale.id === selected)) values.push({ id: selected, name: selected })
  return values
})
const outcomes = Object.entries(formLabels).map(([id, name]) => ({ id, name }))

watch(() => props.filters, filters => { current.value = filters })

function update(patch: AcquisitionReportQuery) {
  const query = { ...current.value, ...patch }
  const error = props.change(query)
  if (!error) current.value = query
  return error
}

async function changeDateRange(value: [string, string] | undefined) {
  const [startDate, endDate] = value ?? []
  if (startDate && endDate) {
    if (dateRange.value?.[0] === startDate && dateRange.value?.[1] === endDate) return
    dateError.value = update({ startDate, endDate }) ?? ''
    if (dateError.value) displayedRange.value = value
    return
  }
  if (startDate || endDate || !dateRange.value) return
  displayedRange.value = undefined
  dateError.value = update({ startDate: undefined, endDate: undefined }) ?? ''
  await nextTick()
  displayedRange.value = dateRange.value
}

function selectedString(value: unknown) {
  return typeof value === 'string' && value ? value : undefined
}

function changeLanguage(value: unknown) {
  const locale = selectedString(value)
  const { pageId, pageUrl } = current.value
  const keep = !locale || props.directory?.pageOptions.some(page => page.id === pageId && page.locale === locale)
  update({ locale, pageId: keep ? pageId : undefined, pageUrl: keep ? pageUrl : undefined })
}

function changePage(value: unknown) {
  const page = selectedString(value)
  update({
    pageId: page?.startsWith('id:') ? page.slice(3) : undefined,
    pageUrl: page?.startsWith('url:') ? page.slice(4) : undefined,
  })
}

function changeOutcome(value: unknown) {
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
    <DateRangePicker
      class="w-72 max-w-full"
      mode="docked"
      :confirm-docked="false"
      :display-value="dateText"
      label="Date range"
      placeholder="Date range"
      locale="en-GB"
      :model-value="displayedRange"
      :error="Boolean(dateError)"
      :error-text="dateError"
      @update:model-value="changeDateRange"
    />
    <div class="w-40 min-w-0" role="group" :aria-label="isAcquisition ? 'Channel' : 'Page'">
      <SelectInput
        v-if="isAcquisition"
        placeholder="All channels"
        :searchable="false"
        :model-value="current.channel"
        :data="channels"
        @update:model-value="update({ channel: selectedString($event) })"
      />
      <SelectInput
        v-else
        placeholder="All pages"
        :model-value="selectedPage"
        :data="pages"
        @update:model-value="changePage"
      />
    </div>
    <Popover v-model:open="open">
      <PopoverTrigger as-child>
        <IconButton
          type="button"
          :variant="moreCount ? 'tonal' : 'standard'"
          :aria-label="moreCount ? `More filters (${moreCount} active)` : 'More filters'"
          title="More filters"
        >
          <Icon name="filter-3" />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" class="p-4">
        <div class="grid w-64 gap-3" role="group" aria-label="More filters">
          <SelectInput
            label="Language"
            placeholder="All languages"
            :searchable="false"
            :model-value="current.locale"
            :data="locales"
            @update:model-value="changeLanguage"
          />
          <template v-if="isAcquisition">
            <SelectInput
              label="Page"
              placeholder="All pages"
              :model-value="selectedPage"
              :data="pages"
              @update:model-value="changePage"
            />
            <SelectInput
              label="Outcome"
              placeholder="All forms"
              :searchable="false"
              :model-value="current.form"
              :data="outcomes"
              @update:model-value="changeOutcome"
            />
          </template>
          <Button v-if="canReset" type="button" variant="text" class="justify-self-start" @click="reset(); open = false">Reset filters</Button>
        </div>
      </PopoverContent>
    </Popover>
  </section>
</template>
