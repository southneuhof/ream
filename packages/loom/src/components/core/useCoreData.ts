import { getCurrentInstance } from 'vue'
import type { LoadSignalContext, RecordIdentity } from '../../contracts'
import { recordKey, type QueryKey, type QueryNamespace, type QueryValues, type RecordKeyInput } from '../../query/client'
import { sourceScope, type Source } from '../../resources/define'

export const instanceIdentity = (fallback: string): string => {
  const instance = getCurrentInstance()
  return instance ? `${fallback}-${instance.uid}` : fallback
}

export const recordCacheKey = (
  resource: string, id: RecordIdentity | undefined, variant: RecordKeyInput['variant'], namespace: QueryNamespace | undefined,
  scope: QueryValues, source?: Pick<Source<LoadSignalContext, unknown>, 'key' | 'operation' | 'scope'>,
): QueryKey => recordKey({
  resource: source?.key ?? resource, id: id ?? null, variant, operation: source?.operation,
  namespace: source ? undefined : namespace, searchParameters: sourceScope(source, scope),
})
