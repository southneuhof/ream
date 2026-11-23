<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useFrameworkQueryClient } from '@southneuhof/loom'
import { api } from '@/framework/apostrophe/actions'
import { useColorPreference } from '@/stores/colorpreference'
import { session } from '@/session'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import Popover from '@southneuhof/loom/components/base/Popover.vue'

const profileData = computed(() => session.value?.account)
const router = useRouter()
const cache = useFrameworkQueryClient()
const signOutError = ref('')
const open = ref(false)
const signingOut = ref(false)
const colorPreference = useColorPreference()

async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  signOutError.value = ''
  try {
    if (router.currentRoute.value.name === 'editor') {
      const failure = await router.replace({ name: 'pages' })
      if (failure) return
    }
    session.value = await api.logout()
    cache.clear()
    await router.replace({ name: 'login' })
  } catch {
    signOutError.value = 'Sign-out failed. Try again.'
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <Popover v-model="open" match-width side="top" :side-offset="12" :align-offset="-8" content-class="w-[var(--reka-popover-trigger-width)] gap-2 rounded-xl p-3 shadow-xl">
    <template #trigger>
      <button
        type="button"
        class="overlay flex w-full items-center gap-3 rounded-2xl bg-surface-container-highest p-2.5 text-left outline-none after:bg-on-surface-hover focus-visible:ring-2 focus-visible:ring-primary focus-visible:after:bg-on-surface-active active:after:bg-on-surface-active"
        aria-label="Open account menu"
      >
        <span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-container text-on-primary-container">
          <Icon aria-hidden="true" name="user" size="lg" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium">{{ profileData?.title || 'Account' }}</span>
          <span class="block truncate text-xs text-on-surface-variant">{{ profileData?.username || '' }}</span>
        </span>
        <Icon aria-hidden="true" name="arrow-up-s" size="base" class="shrink-0 text-on-surface-variant" />
      </button>
    </template>
    <template #content>
      <div class="border-b border-outline-variant px-2 pb-2">
        <p class="font-semibold">{{ profileData?.title || 'Account' }}</p>
        <p class="text-sm text-on-surface">{{ profileData?.username || '' }}</p>
      </div>
      <p v-if="signOutError" role="alert" class="text-sm text-error">{{ signOutError }}</p>
      <div class="flex flex-col gap-1">
        <button
          type="button"
          class="overlay flex w-full items-center justify-between rounded-lg px-2 py-2 text-left after:bg-on-surface-hover active:after:bg-on-surface-active"
          @click="colorPreference.toggle()"
        >
          <span>Mode Tampilan</span>
          <Icon aria-hidden="true" :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" />
        </button>
        <button
          type="button"
          class="overlay flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-error after:bg-error-hover active:after:bg-error-active"
          :disabled="signingOut"
          @click="signOut"
        >
          <Icon aria-hidden="true" name="logout-box" />
          {{ signingOut ? 'Keluar…' : 'Keluar' }}
        </button>
      </div>
    </template>
  </Popover>
</template>
