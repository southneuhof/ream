import { expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useNamespacedQuery } from '../namespace'
import type { QueryLocationAdapter, QueryValues } from '../client'
import { withApp } from './harness'

it('isolates URL bindings, applies defaults, restores history and avoids duplicate writes', async () => {
  const subscriptions = new Map<string, (values: QueryValues) => void>()
  const write = vi.fn()
  const query: QueryLocationAdapter = {
    read: name => name === 'roles' ? { page: '3', tags: 'a' } : {},
    write,
    watch(name, notify) {
      subscriptions.set(name, notify)
      return () => subscriptions.delete(name)
    },
  }
  const namespace = ref('roles')
  const { result: [roles, users], app } = withApp(() => [
    useNamespacedQuery({ namespace, defaults: { page: 1, active: false, tags: [] } }),
    useNamespacedQuery({ namespace: 'users', defaults: { page: 1 } }),
  ], { adapters: { query } })

  expect(roles.values.value).toEqual({ page: 3, active: false, tags: ['a'] })
  roles.update({ page: 4 })
  roles.update({ page: 4 })
  expect(write).toHaveBeenCalledExactlyOnceWith('roles', { page: 4, active: false, tags: ['a'] })
  subscriptions.get('roles')!({ page: '3' })
  expect(roles.values.value.page).toBe(3)
  subscriptions.get('roles')!({ page: 'invalid', active: 'true' })
  expect(roles.values.value).toEqual({ page: 1, active: true, tags: [] })
  expect(users.values.value).toEqual({ page: 1 })
  expect(write).toHaveBeenCalledOnce()

  namespace.value = 'archived'
  await nextTick()
  expect(subscriptions.has('roles')).toBe(false)
  roles.update({ page: 2 })
  expect(write).toHaveBeenLastCalledWith('archived', { page: 2, active: false, tags: [] })
  app.unmount()
  expect(subscriptions.size).toBe(0)
})
