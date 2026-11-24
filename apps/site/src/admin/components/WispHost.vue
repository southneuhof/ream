<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { WispChat, useWispChat } from '@southneuhof/wisp-vue-ui'
import '@southneuhof/wisp-vue-ui/style.css'
import { api } from '@/framework/apostrophe/actions'
import { session } from '@/session'

const props = defineProps<{ accountId: string; url: string }>()
const chat = useWispChat({ url: props.url })
const lifetime = new AbortController()
const connection = ref<'idle' | 'connecting' | 'ready' | 'failed'>('idle')

chat.client.auth.signOut()

async function connect() {
  if (connection.value === 'connecting' || lifetime.signal.aborted) return
  connection.value = 'connecting'
  try {
    const credentials = await api.wispSession(lifetime.signal)
    if (lifetime.signal.aborted) return
    await chat.client.auth.setSession(credentials)
    if (!lifetime.signal.aborted) connection.value = 'ready'
  } catch {
    if (lifetime.signal.aborted) return
    chat.client.auth.signOut()
    connection.value = 'failed'
  }
}

function disconnect() {
  if (lifetime.signal.aborted) return
  lifetime.abort()
  chat.client.auth.signOut()
}

watch(session, current => {
  if (current?.account?.id !== props.accountId || current?.wispUrl !== props.url) disconnect()
}, { flush: 'sync' })
onMounted(connect)
onBeforeUnmount(disconnect)
</script>

<template>
  <div>
    <div v-show="connection === 'ready' && chat.state.value.status === 'authenticated'">
      <WispChat
        :chat="chat"
        :messages="{ openChat: 'Wisp' }"
        :theme="{
          fontFamily: 'Geist Sans, system-ui, sans-serif',
          accent: 'rgb(var(--md-sys-color-primary))',
          primaryForeground: 'rgb(var(--md-sys-color-on-primary))',
          background: 'rgb(var(--md-sys-color-surface))',
          foreground: 'rgb(var(--md-sys-color-on-surface))',
          muted: 'rgb(var(--md-sys-color-on-surface-variant))',
          border: 'rgb(var(--md-sys-color-outline-variant))',
          danger: 'rgb(var(--md-sys-color-error))',
          menuBackground: 'rgb(var(--md-sys-color-surface-container))',
          menuHover: 'rgb(var(--md-sys-color-surface-container-high))',
        }"
      />
    </div>
    <button
      v-if="connection === 'failed' || (connection === 'ready' && chat.state.value.status !== 'authenticated')"
      class="wisp-reconnect fixed bottom-5 left-1/2 z-30 -translate-x-1/2 rounded-full bg-primary px-3 py-2 text-xs font-semibold text-on-primary shadow-lg focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      type="button"
      @click="connect"
    >
      {{ connection === 'failed' ? 'Retry Wisp' : 'Connect to Wisp' }}
    </button>
  </div>
</template>

<style scoped>
:deep(.wisp-ui > button)::before {
  content: '\f36b' / ''; /* Remix Icon sparkling-2-line */
  font: normal 14px/1 remixicon;
}

@media (width < 1024px) {
  .wisp-reconnect,
  :deep(.wisp-ui > button),
  :deep(.wisp-floating) {
    bottom: var(--mobile-navigation-clearance);
  }
  :deep(.wisp-floating) {
    max-height: calc(100dvh - var(--mobile-navigation-clearance) - env(safe-area-inset-top) - 1rem);
  }
}
</style>
