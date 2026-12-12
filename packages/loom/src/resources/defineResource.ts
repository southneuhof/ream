import { resourceOperations } from '../contracts/access'
import type { RecordIdentity } from '../contracts/load'
import type { RawSchema, RawSchemaOutput } from '../schemas/contracts'
import { routeRequirement } from './access'
import type { Resource, ResourceAction, ResourceCreateDeclaration, ResourceUpdateDeclaration } from './operations'

export function defineResource<
  R extends object,
  I extends RecordIdentity,
  Q extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
  const A extends Record<string, ResourceAction<R, I>> = {},
  Create extends RawSchema<object, object> = RawSchema<object, object>,
  Update extends RawSchema<object, object> = RawSchema<object, object>,
>(
  definition: { identity: (record: R) => I } & Omit<Resource<NoInfer<R>, NoInfer<I>, Q, C, A>, 'routeAccess' | 'identity' | 'create' | 'update' | 'actions'> & {
    create?: ResourceCreateDeclaration<NoInfer<R>, NoInfer<RawSchemaOutput<Create>>> & { schema: Create }
    update?: ResourceUpdateDeclaration<NoInfer<R>, NoInfer<I>, C, NoInfer<RawSchemaOutput<Update>>> & { schema: Update }
    actions?: A & Record<string, ResourceAction<NoInfer<R>, NoInfer<I>>>
  },
): Resource<R, I, Q, C, A, RawSchemaOutput<Create>, RawSchemaOutput<Update>> {
  const routeAccess = resourceOperations.flatMap(operation => {
    const entry = definition[operation]
    return entry?.route ? [routeRequirement(definition.key, operation, entry.route.name, entry.permission)] : []
  })
  for (const [name, action] of Object.entries(definition.actions ?? {})) {
    if ('run' in action && action.route) {
      const permission = typeof action.permission === 'function' ? action.routePermission! : action.permission
      routeAccess.push(routeRequirement(definition.key, name, action.route.name, permission))
    }
  }
  return { ...definition, routeAccess }
}
