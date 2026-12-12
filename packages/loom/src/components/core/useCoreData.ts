import { getCurrentInstance } from 'vue'
import type { RecordIdentity } from '../../contracts/load'
import type { QueryKey, QueryNamespace, QueryValues } from '../../query/contracts'
import { recordKey, type RecordKeyInput } from '../../query/keys'
import { sourceScope, type Source } from '../../resources/source'
import type { LoadSignalContext } from '../../contracts/load'

export function instanceIdentity(fallback: string): string {
  const instance = getCurrentInstance()
  return instance ? `${fallback}-${instance.uid}` : fallback
}

export function recordCacheKey(resource: string, id: RecordIdentity | undefined, variant: RecordKeyInput['variant'], namespace: QueryNamespace | undefined, scope: QueryValues, source?: Pick<Source<LoadSignalContext, unknown>, 'key' | 'operation' | 'scope'>): QueryKey {
  return recordKey({ resource: source?.key ?? resource, id: id ?? null, variant, operation: source?.operation, namespace: source ? undefined : namespace, searchParameters: sourceScope(source, scope) })
}
