import type { RecordIdentity } from '../contracts/load'
import type { QueryKey, QueryNamespace, QueryValues } from './contracts'

export function normalizeQueryFilters(filters: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value != null && value !== ''))
}

export function stableValue(value: unknown): unknown {
  if (value == null) return null
  if (Array.isArray(value)) return value.map(stableValue)
  if (value instanceof Date) return value.toISOString()
  if (typeof value !== 'object') return value
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort().filter(key => record[key] !== undefined)
  return Object.fromEntries(keys.map(key => [key, stableValue(record[key])]))
}

interface SourceKey {
  resource: string
  operation?: string
  namespace?: QueryNamespace
  searchParameters?: QueryValues
}
export interface CollectionKeyInput extends SourceKey {
  query?: QueryValues
}
export interface RecordKeyInput extends SourceKey {
  id: RecordIdentity | null
  variant: 'display' | 'form' | 'edit-record'
}
export const resourceKey = (resource: string): QueryKey => ['resource', resource]
export const collectionKeyPrefix = (resource: string): QueryKey => [...resourceKey(resource), 'list']
export const recordKeyPrefix = (resource: string, id: RecordIdentity | null): QueryKey => [...resourceKey(resource), 'detail', stableValue(id)]
export const resourceOptionsKeyPrefix = (resource: string): QueryKey => [...resourceKey(resource), 'options']
export const isSameKey = (left: QueryKey, right: QueryKey): boolean => JSON.stringify(left) === JSON.stringify(right)

const filtersKey = (values: QueryValues = {}) => stableValue(normalizeQueryFilters(values))

export function resourceOptionsKey({ resource, operation, namespace, query, searchParameters }: CollectionKeyInput): QueryKey {
  return [...resourceOptionsKeyPrefix(resource), operation ?? null, namespace ?? null, filtersKey(query), filtersKey(searchParameters)]
}
export function collectionKey({ resource, query, searchParameters, namespace, operation }: CollectionKeyInput): QueryKey {
  return [...collectionKeyPrefix(resource), operation ?? null, namespace ?? null, filtersKey(query), filtersKey(searchParameters)]
}
export function recordKey({ resource, id, variant, namespace, searchParameters, operation }: RecordKeyInput): QueryKey {
  return [...recordKeyPrefix(resource, id), variant, operation ?? null, namespace ?? null, filtersKey(searchParameters)]
}
