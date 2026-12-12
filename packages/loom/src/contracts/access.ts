/** Backend authorization stays authoritative. */

const rowOperations = ['detail', 'update', 'delete'] as const
export const resourceOperations = ['list', 'create', ...rowOperations] as const
export type ResourceOperation = typeof resourceOperations[number]
export type StandardRowOperation = typeof rowOperations[number]

export function isStandardRowOperation(operation: string): operation is StandardRowOperation {
  return rowOperations.some((candidate) => candidate === operation)
}

export type ResourceCustomOperation = string & {}

export type ResourceAccessOperation = ResourceOperation | ResourceCustomOperation

export interface AccessRequest<TRecord = object> {
  operation: ResourceAccessOperation
  permission?: string | null
  record?: TRecord
}

export interface AccessAdapter {
  allows: (request: AccessRequest) => boolean
}
