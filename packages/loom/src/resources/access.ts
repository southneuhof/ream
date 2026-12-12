import type { ResourceCustomCommand, ResourceVisibility } from './operations'
import type { RecordIdentity } from '../contracts/load'
import type { AccessAdapter } from '../contracts/access'

export interface ResourceRouteRequirement {
  readonly name: string
  readonly resourceKey: string
  readonly operation: string
  readonly permissions: readonly (string | null)[]
}

export function createResourceRouteAccess(resources: readonly { readonly routeAccess: readonly ResourceRouteRequirement[] }[]) {
  const routes = new Map<string, ResourceRouteRequirement>()
  for (const { routeAccess } of resources) {
    for (const requirement of routeAccess) {
      const existing = routes.get(requirement.name)
      if (existing && (existing.resourceKey !== requirement.resourceKey || existing.operation !== requirement.operation
        || existing.permissions.length !== requirement.permissions.length
        || existing.permissions.some((permission, index) => permission !== requirement.permissions[index]))) {
        throw new Error(`[loom] Route action conflict for "${requirement.name}".`)
      }
      routes.set(requirement.name, requirement)
    }
  }
  return (name: string, access: AccessAdapter): boolean | undefined => {
    const requirement = routes.get(name)
    if (!requirement) return undefined
    const decisions = requirement.permissions.map(permission => access.allows({ operation: requirement.operation, permission }))
    return decisions.length > 0 && decisions.every(Boolean)
  }
}

export function standardAllowed<TRecord extends object>(
  access: AccessAdapter, operation: string, permission: string | null,
  visible?: ResourceVisibility<TRecord>['visible'], record?: TRecord,
): boolean {
  return access.allows({ operation, permission, ...(record && { record }) })
    && (visible?.({ record, access }) ?? true)
}

export function assertAllowed<TRecord extends object>(
  resource: string, access: AccessAdapter, operation: string, permission: string | null,
  visible?: ResourceVisibility<TRecord>['visible'], record?: TRecord,
): void {
  if (!standardAllowed(access, operation, permission, visible, record)) {
    throw new Error(`[loom] Resource "${resource}" action "${operation}" is not allowed.`)
  }
}

export function customAllowed<TRun extends (...args: never[]) => unknown, TIdentity extends RecordIdentity, TRecord extends object>(
  name: string, access: AccessAdapter, action: ResourceCustomCommand<TRun, TIdentity, TRecord>, args: Parameters<TRun>, record?: TRecord,
): boolean {
  const { permission } = action
  const policy = typeof permission === 'function' ? permission(...args) : permission
  const required = policy === null || typeof policy === 'string' ? [policy] : policy
  if (!required.length || !required.every(code => code !== '' && standardAllowed(access, name, code, undefined, record))) return false
  if (record && Object.hasOwn(record, 'allowedOperations')) {
    const operations = Reflect.get(record, 'allowedOperations')
    if (!Array.isArray(operations) || !operations.every(code => typeof code === 'string' && code.length > 0) || !operations.includes(name)) return false
  }
  return action.visible?.({ record, access }) ?? true
}

export function routeRequirement(resourceKey: string, operation: string, name: string, permission: string | null | readonly string[]): ResourceRouteRequirement {
  const permissions = permission === null || typeof permission === 'string' ? [permission] : [...new Set(permission)].sort()
  return { name, resourceKey, operation, permissions }
}
