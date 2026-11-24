<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { AcquisitionReport, AcquisitionReportQuery, SearchReport } from '@carta/contracts'
import Button from '@southneuhof/loom/components/base/Button.vue'
import { channelLabel, formLabels } from './report'

const props = defineProps<{
  filters: AcquisitionReportQuery
  directory?: Pick<SearchReport, 'period' | 'locales' | 'pageOptions'>
  channelOptions?: AcquisitionReport['channelOptions']
  apply: (input: AcquisitionReportQuery) => string | undefined
}>()
const emit = defineEmits<{ reset: [] }>()
type Form = AcquisitionReport['submissions'][number]['form']
const draft = reactive<{ startDate: string; endDate: string; locale: string; page: string; channel: string; form: Form | '' }>({
  startDate: '', endDate: '', locale: '', page: '', channel: '', form: '',
})
const error = ref('')
const fieldClass = 'h-10 w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary'

const pages = computed(() => {
  const options = new Map<string, { id: string; label: string }>()
  for (const page of props.directory?.pageOptions ?? []) {
    if (!page.id || (draft.locale && page.locale !== draft.locale)) continue
    const id = 'id:' + page.id
    if (!options.has(id)) options.set(id, { id, label: page.title ? `${page.title} · ${page.editorPath ?? page.url}` : page.url })
  }
  const current = draft.page
  if (current && !options.has(current)) options.set(current, { id: current, label: current.slice(current.indexOf(':') + 1) })
  return [...options.values()].sort((left, right) => left.label.localeCompare(right.label))
})
const channels = computed(() => {
  const values = new Set((props.channelOptions ?? []).map(channel => channel ?? '(not set)'))
  if (draft.channel) values.add(draft.channel)
  return [...values].sort((left, right) => channelLabel(left).localeCompare(channelLabel(right)))
})
const locales = computed(() => {
  const values = props.directory?.locales ?? []
  return draft.locale && !values.some(locale => locale.name === draft.locale)
    ? [...values, { name: draft.locale, label: draft.locale }]
    : values
})

function loadDraft(filters: AcquisitionReportQuery) {
  draft.startDate = filters.startDate ?? props.directory?.period.startDate ?? ''
  draft.endDate = filters.endDate ?? props.directory?.period.endDate ?? ''
  draft.locale = filters.locale ?? ''
  draft.page = filters.pageId ? 'id:' + filters.pageId : filters.pageUrl ? 'url:' + filters.pageUrl : ''
  draft.channel = filters.channel ?? ''
  draft.form = filters.form ?? ''
  error.value = ''
}

watch(() => props.filters, loadDraft, { immediate: true })

watch(() => props.directory?.period, period => {
  if (!period || props.filters.startDate || props.filters.endDate) return
  draft.startDate = period.startDate
  draft.endDate = period.endDate
}, { immediate: true })

function changeLanguage() {
  if (!draft.locale || !draft.page) return
  if (!props.directory?.pageOptions.some(page => page.locale === draft.locale && draft.page === 'id:' + page.id)) {
    draft.page = ''
  }
}

function reset() {
  loadDraft({})
  emit('reset')
}

function submit() {
  error.value = props.apply({
    startDate: draft.startDate || undefined,
    endDate: draft.endDate || undefined,
    locale: draft.locale || undefined,
    pageId: draft.page.startsWith('id:') ? draft.page.slice(3) : undefined,
    pageUrl: draft.page.startsWith('url:') ? draft.page.slice(4) : undefined,
    channel: draft.channel || undefined,
    form: draft.form || undefined,
  }) ?? ''
}
</script>

<template>
  <form aria-label="Report filters" class="rounded-2xl border border-outline-variant bg-surface-container-low p-4 sm:p-5" @submit.prevent="submit">
    <div class="grid grid-cols-2 items-end gap-x-4 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      <label class="grid min-w-0 gap-1.5 text-xs font-medium">
        Start date
        <input v-model="draft.startDate" :class="fieldClass" type="date" :required="!!draft.endDate">
      </label>
      <label class="grid min-w-0 gap-1.5 text-xs font-medium">
        End date
        <input v-model="draft.endDate" :class="fieldClass" type="date" :required="!!draft.startDate">
      </label>
      <label class="grid min-w-0 gap-1.5 text-xs font-medium">
        Language
        <select v-model="draft.locale" :class="fieldClass" aria-label="Language" @change="changeLanguage">
          <option value="">All languages</option>
          <option v-for="locale in locales" :key="locale.name" :value="locale.name">{{ locale.label }}</option>
        </select>
      </label>
      <label class="grid min-w-0 gap-1.5 text-xs font-medium">
        Page
        <select v-model="draft.page" :class="fieldClass" aria-label="Page">
          <option value="">All pages</option>
          <option v-for="page in pages" :key="page.id" :value="page.id">{{ page.label }}</option>
        </select>
      </label>
      <label v-if="channelOptions !== undefined" class="grid min-w-0 gap-1.5 text-xs font-medium">
        Channel
        <select v-model="draft.channel" :class="fieldClass" aria-label="Channel">
          <option value="">All channels</option>
          <option v-for="channel in channels" :key="channel" :value="channel">{{ channelLabel(channel) }}</option>
        </select>
      </label>
      <label v-if="channelOptions !== undefined" class="grid min-w-0 gap-1.5 text-xs font-medium">
        Outcome
        <select v-model="draft.form" :class="fieldClass" aria-label="Outcome">
          <option value="">All forms</option>
          <option v-for="(label, form) in formLabels" :key="form" :value="form">{{ label }}</option>
        </select>
      </label>
      <div class="col-span-2 flex items-center gap-2 sm:col-end-[-1] sm:justify-end">
        <Button type="submit" variant="filled">Apply filters</Button>
        <Button type="button" variant="text" @click="reset">Reset</Button>
      </div>
    </div>
    <p v-if="error" role="alert" class="mt-3 text-sm text-error">{{ error }}</p>
  </form>
</template>
