<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@carta/sdk'
import Logo from '@/assets/corporate/common/Logo.vue'
import Card from '@southneuhof/loom/components/base/Card.vue'
import Toast from '@southneuhof/loom/components/base/Toast.vue'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Spinner from '@southneuhof/loom/components/base/Spinner.vue'
import TextInput from '@southneuhof/loom/components/inputs/TextInput.vue'
import PasswordInput from '@southneuhof/loom/components/inputs/PasswordInput.vue'
import { api } from '../framework/apostrophe/actions'
import { session } from '../session'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const formData = ref({ email: '', password: '' })
const formError = ref('')

const INVALID_CREDENTIALS_MESSAGE = 'Email atau password tidak valid'
const CONNECTION_ERROR_MESSAGE = 'Tidak dapat terhubung ke server. Silakan coba lagi'
const loginMessage = computed(() => ({
  message: formError.value || (session.value === null ? CONNECTION_ERROR_MESSAGE : ''),
  type: 'error' as const,
}))

async function login() {
  if (loading.value) return
  loading.value = true
  formError.value = ''
  try {
    if (!session.value) session.value = await api.session()
    const { email, password } = formData.value
    const credential = email.includes('@') ? { email } : { username: email }
    session.value = await api.login({ ...credential, password })
    const { redirect } = route.query
    if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.includes('\\')) {
      await router.replace(redirect)
    } else {
      await router.replace({ name: 'pages' })
    }
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) formError.value = error.message
    else if ((error instanceof ApiError && error.status < 500) || (error instanceof Error && error.name === 'ZodError')) {
      formError.value = INVALID_CREDENTIALS_MESSAGE
    } else formError.value = CONNECTION_ERROR_MESSAGE
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <Card class="flex flex-col gap-16 p-8">
    <div class="flex flex-row items-center gap-8"><Logo class="w-16" /></div>
    <div class="flex flex-col gap-4">
      <div class="text-lg">Welcome to</div>
      <div class="text-4xl font-bold">Admin Panel</div>
    </div>
    <form class="flex flex-col items-center gap-4" @submit.prevent="login">
      <TextInput class="w-full" :model-value="formData.email" @update:model-value="(value) => (formData.email = String(value))" label="Email" required />
      <PasswordInput class="w-full" :model-value="formData.password" @update:model-value="(value) => (formData.password = String(value))" label="Password" required />
      <div v-if="!loading" class="flex w-full flex-row items-center gap-2">
        <Button :disabled="loading" type="submit" class="mt-6 w-full">Login</Button>
      </div>
      <Button v-else disabled variant="tonal" class="mt-6 w-full"><Spinner /></Button>
    </form>
    <div class="flex w-full items-center justify-center">
      <Toast v-if="loginMessage.message" :type="loginMessage.type" role="alert">{{ loginMessage.message }}</Toast>
    </div>
    <div class="text-center text-muted">Company Ltd.</div>
  </Card>
</template>
