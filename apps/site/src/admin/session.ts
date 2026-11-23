import { shallowRef } from 'vue'
import type { Session } from '@carta/contracts'
import { api } from './framework/apostrophe/actions'

export const session = shallowRef<Session | null>(null)
export const sessionError = shallowRef<unknown>(null)

export function allows(permission?: string | null) {
  return !permission || !!session.value?.permissions.some(current => current === permission)
}

export async function refreshSession() {
  try {
    session.value = await api.session()
    sessionError.value = null
  } catch (error) {
    session.value = null
    sessionError.value = error
  }
}
