<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { Icon, useResource } from '@southneuhof/loom'
import { Button } from '@southneuhof/loom-m3-vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { masters } from '../master-resources'

const props = defineProps<{ kind: MasterKind; record: Master; locale: string }>()
const resource = useResource(() => masters[props.kind])
const router = useRouter()
const pending = ref(false)
const error = ref('')

async function createDraft() {
  pending.value = true
  error.value = ''
  const { kind, record, locale } = props
  try {
    await resource.commands.localize.run(record, locale)
    await router.push({ name: kind + '-edit', params: { id: record.id }, query: { aposLocale: locale } })
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Could not create the translation.'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="flex flex-col items-end gap-1">
    <Button type="button" :disabled="pending" @click.stop="createDraft">
      <template #leading><Icon name="add" aria-hidden="true" /></template>
      Create draft
    </Button>
    <p v-if="error" role="alert" class="max-w-48 whitespace-normal text-xs text-error">{{ error }}</p>
  </div>
</template>
