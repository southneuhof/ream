import type { RecordIdentity, RecordIdentityValue } from '../contracts/load'
import { stableValue } from '../query/keys'

export function isRecordIdentity(value: unknown): value is RecordIdentity {
  const scalar = (part: unknown): part is RecordIdentityValue => typeof part === 'string' || typeof part === 'number' && Number.isFinite(part)
  if (scalar(value)) return true
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parts = Object.values(value)
  return parts.length > 0 && parts.every(scalar)
}

export function checkIdentityValue(resource: string, operation: string, value: unknown): asserts value is RecordIdentity {
  if (!isRecordIdentity(value)) throw new Error(`[loom] Resource "${resource}" identity "${operation}" is malformed.`)
}

export function identityToken(value: RecordIdentity): string {
  return JSON.stringify(stableValue(value))
}

export function resolveIdentity<TRecord, TId extends RecordIdentity>(resource: string, identity: (record: TRecord) => TId, record: TRecord, operation: string): TId {
  const id = identity(record)
  checkIdentityValue(resource, operation, id)
  return id
}

export function sameIdentity(left: unknown, right: RecordIdentity): boolean {
  return isRecordIdentity(left) && identityToken(left) === identityToken(right)
}

export function bindRecordContext<TId extends RecordIdentity, TContext extends { id?: unknown }>(resource: string, operation: string, id: TId, context: TContext): Omit<TContext, 'id'> & { id: TId } {
  if (context.id !== undefined && !sameIdentity(context.id, id)) {
    throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Resource "${resource}" operation "${operation}" loader identity conflicts with its binding.`)
  }
  return { ...context, id }
}
