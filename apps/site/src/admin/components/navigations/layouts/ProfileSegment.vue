<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import { Icon, useFrameworkQueryClient } from '@southneuhof/loom'
import { api } from '@/framework/apostrophe/actions'
import { useColorPreference } from '@/stores/colorpreference'
import { session } from '@/session'
import { Button, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@southneuhof/loom-m3-vue'

const profileData = computed(() => session.value?.account)
const router = useRouter()
const cache = useFrameworkQueryClient()
const signingOut = ref(false)
const colorPreference = useColorPreference()

async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    const route = router.currentRoute.value
    if (route.meta.editorPane) {
      const failure = await router.replace({ name: route.name === 'articles-detail' ? 'articles' : 'pages' })
      if (failure) return
    }
    session.value = await api.logout()
    cache.clear()
    await router.replace({ name: 'auth-login' })
  } catch {
    toast.error('Sign-out failed. Try again.')
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <Menu>
    <MenuTrigger as-child>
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
    </MenuTrigger>
    <MenuContent side="top" :side-offset="12" align="start" match-width>
      <div class="px-3 py-2 wrap-break-word">
        <p class="font-semibold">{{ profileData?.title || 'Account' }}</p>
        <p class="text-sm text-on-surface">{{ profileData?.username || '' }}</p>
      </div>
      <MenuSeparator />
      <MenuItem @select="colorPreference.toggle()">
        Mode Tampilan
        <template #leading><Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" /></template>
      </MenuItem>
      <MenuItem :disabled="signingOut" class="text-error" @select="signOut">
        <template #leading><Icon name="logout-box" /></template>
        {{ signingOut ? 'Keluar…' : 'Keluar' }}
      </MenuItem>
    </MenuContent>
  </Menu>
</template>
