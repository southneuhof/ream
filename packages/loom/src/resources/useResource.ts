import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { isCancelledError } from '@tanstack/vue-query'
import type { RouteLocationRaw } from 'vue-router'
import { useResourceRuntime } from '../adapters/resourceRuntime'
import type { RecordIdentity, ResourceOperation } from '../contracts'
import { isStandardRowOperation } from '../contracts/access'
import { WriteRefreshError } from '../contracts/results'
import { invalidateResourceData, type ResourceInvalidation } from '../query/client'
import { assertAllowed, customAllowed, standardAllowed } from './access'
import { resolveIdentity, sameIdentity } from './identity'
import type { Resource, ResourceAction, ResourceCommands, ResourceRoute, ResourceStaticRoute } from './operations'

export function routeTarget<I extends RecordIdentity>(route?: ResourceRoute<I> | ResourceStaticRoute, id?: I): RouteLocationRaw | undefined {
  if (!route) return
  const params = typeof route.params === 'function' ? id === undefined ? undefined : route.params(id) : route.params
  if (typeof route.params === 'function' && params === undefined) return
  return { name: route.name, ...(params && { params }) } as RouteLocationRaw
}

export function useResource<R extends object, I extends RecordIdentity, Q extends object, C extends object, A extends object>(
  source: MaybeRefOrGetter<Resource<R, I, Q, C, A> | undefined>,
) {
  const { adapters: { access }, queryClient } = useResourceRuntime()
  const resource = () => toValue(source)

  function can(operation: ResourceOperation, record?: R) {
    const policy = resource()?.[operation]
    return !!policy && standardAllowed(access, operation, policy.permission, policy.visible, isStandardRowOperation(operation) ? record : undefined)
  }

  function requireAccess(operation: ResourceOperation, record?: R) {
    const current = resource()
    const policy = current?.[operation]
    if (!current || !policy) throw new Error(`[loom] Resource operation "${operation}" is unavailable.`)
    assertAllowed(current.key, access, operation, policy.permission, policy.visible, record)
  }

  function checkRecord(operation: ResourceOperation, id: RecordIdentity, record: R) {
    const current = resource()
    if (!current || !sameIdentity(resolveIdentity(current.key, current.identity, record, operation), id)) {
      throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Loaded ${operation} record has a different identity.`)
    }
    requireAccess(operation, record)
  }

  async function refreshWrite(key: string, operation: string, result: unknown, related: readonly string[] = [], target?: Omit<ResourceInvalidation, 'resource'>) {
    const refresh = async () => {
      const results = await Promise.allSettled([
        invalidateResourceData(queryClient, { resource: key, ...target }, true),
        ...[...new Set(related)].filter(resource => resource !== key).map(resource => invalidateResourceData(queryClient, { resource }, true)),
      ])
      const failures = results.filter(result => result.status === 'rejected')
      const failure = failures.find(result => !isCancelledError(result.reason)) ?? failures[0]
      if (failure) throw failure.reason
    }
    try {
      await refresh()
    } catch (error) {
      if (!isCancelledError(error)) throw new WriteRefreshError(operation, key, result, refresh, error)
    }
  }

  async function save(operation: 'create' | 'update', run: () => Promise<R> | R, id?: I, original?: R) {
    const current = resource()
    if (!current) throw new Error('[loom] Resource is unavailable.')
    requireAccess(operation, original)
    const result = await run()
    let resultId: RecordIdentity
    try {
      resultId = resolveIdentity(current.key, current.identity, result, operation)
      if (id !== undefined && !sameIdentity(resultId, id)) throw new Error('The result identity differs from the edited record.')
    } catch (cause) {
      const failure: unknown = await invalidateResourceData(queryClient, { resource: current.key, id }, true).catch(error => error)
      throw Object.assign(new Error(`[loom][RESOURCE_RESULT_INVALID] The ${operation} write may have completed. The result identity is invalid.`, {
        cause: failure === undefined ? cause : new AggregateError([cause, failure]),
      }), { code: 'RESOURCE_RESULT_INVALID', operation, retryable: false, postWrite: true, writeOutcome: 'uncertain' })
    }
    await refreshWrite(current.key, operation, result, current[operation]?.invalidates, { id: resultId })
    return result
  }

  async function deleteRecord(record: R) {
    const current = resource()
    if (!current?.delete) throw new Error('[loom] Resource delete is unavailable.')
    const id = resolveIdentity(current.key, current.identity, record, 'delete')
    requireAccess('delete', record)
    const result = await current.delete.run(record)
    await refreshWrite(current.key, 'delete', result, current.delete.invalidates, { id, outcome: 'removed' })
    return result
  }

  const commandHandles = computed(() => {
    const current = resource()
    const key = current?.key
    const handles = Object.entries<ResourceAction<R, I>>(current?.actions ?? {}).flatMap(([name, action]) => {
      if (key === undefined || !('run' in action)) return []
      const handle = (record?: R) => {
        const can = (...args: never[]) => customAllowed(name, access, action, args, record)
        return {
          can,
          async run(...args: never[]) {
            if (!can(...args)) throw new Error(`[loom] Resource "${key}" action "${name}" is not allowed.`)
            const result = await action.run(...args)
            await refreshWrite(key, name, result, action.invalidates)
            return result
          },
          route: action.route,
          withContext: ({ record }: { record: R }) => handle(record),
        }
      }
      return [[name, handle()]]
    })
    return Object.fromEntries(handles) as ResourceCommands<A, I, R>
  })

  return {
    get commands() { return commandHandles.value },
    can, requireAccess, checkRecord, save, deleteRecord,
    invalidate: async (id?: I) => {
      const current = resource()
      if (current) await invalidateResourceData(queryClient, { resource: current.key, id })
    },
  }
}
