<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Icon, useFrameworkQueryClient } from '@southneuhof/loom'
import { api } from '@/framework/apostrophe/actions'
import { useColorPreference } from '@/stores/colorpreference'
import { session } from '@/session'
import { Button, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'

const profileData = computed(() => session.value?.account)
const router = useRouter()
const cache = useFrameworkQueryClient()
const signOutError = ref('')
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
  <Popover>
    <PopoverTrigger as-child>
      <Button
        variant="text"
        size="md"
        class="h-auto w-full justify-start gap-3 rounded-2xl bg-surface-container-highest p-2.5 text-left text-on-surface"
        v-bind="{ 'aria-label': 'Open account menu' }"
      >
        <span class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface-container text-on-primary-container">
          <Icon name="user" size="lg" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium">{{ profileData?.title || 'Account' }}</span>
          <span class="block truncate text-xs text-on-surface-variant">{{ profileData?.username || '' }}</span>
        </span>
        <Icon name="arrow-up-s" size="base" class="shrink-0 text-on-surface-variant" />
      </Button>
    </PopoverTrigger>
    <PopoverContent side="top" :side-offset="12" align="start" match-width class="flex flex-col gap-1 p-2">
      <div class="px-3 py-2 wrap-break-word">
        <p class="font-semibold">{{ profileData?.title || 'Account' }}</p>
        <p class="text-sm text-on-surface">{{ profileData?.username || '' }}</p>
      </div>
      <p v-if="signOutError" role="alert" class="text-sm text-error">{{ signOutError }}</p>
      <Button variant="text" class="justify-start" @click="colorPreference.toggle()">
        <template #leading><Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" /></template>
        Mode Tampilan
      </Button>
      <Button variant="text" tone="error" :disabled="signingOut" class="justify-start" @click="signOut">
        <template #leading><Icon name="logout-box" /></template>
        {{ signingOut ? 'Keluar…' : 'Keluar' }}
      </Button>
    </PopoverContent>
  </Popover>
</template>
