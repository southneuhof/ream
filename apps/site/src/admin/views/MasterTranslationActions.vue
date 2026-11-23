<script setup lang="ts">
import type { Master, MasterKind } from '@carta/contracts'
import { ApiError } from '@carta/sdk'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../framework/apostrophe/actions'
import { masters } from '../master-resources'

const props = defineProps<{ kind: MasterKind; record: Master; locale: string }>()
const router = useRouter()
const pending = ref(false)
const error = ref('')

async function createDraft() {
  pending.value = true
  error.value = ''
  const { kind, record, locale } = props
  try {
    await api.masters.localize(kind, record.id, { toLocale: locale }, { aposLocale: record.locale })
      .catch(async cause => {
        if (cause instanceof ApiError && cause.code !== 'already-localized' && !cause.postWrite && cause.status < 500) throw cause
        await api.masters.detail(kind, record.id, undefined, { aposLocale: locale }).catch(() => { throw cause })
      })
    await masters[kind].invalidate({ id: record.id })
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
      <template #icon><Icon name="add" aria-hidden="true" /></template>
      Create draft
    </Button>
    <p v-if="error" role="alert" class="max-w-48 whitespace-normal text-xs text-error">{{ error }}</p>
  </div>
</template>
