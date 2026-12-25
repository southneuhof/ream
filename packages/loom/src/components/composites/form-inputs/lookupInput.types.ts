import type { FieldVariant } from '@southneuhof/loom-m3-core'
import type { CollectionLoadContext, CollectionResult, Load, RecordIdentity, RecordLoadContext, RecordResult } from '../../../contracts'
import type { QueryNamespace } from '../../../query/client'
import type { Source } from '../../../resources/define'
import type { TableColumnEntry, TableDefinition } from '../../../tables'

export type LookupModelValue<TValue extends object> = string | number | TValue | TValue[] | null
export type LookupTable<TValue extends object, TContext extends object = Readonly<Record<string, unknown>>> =
  TableDefinition<TValue, Readonly<Record<string, TableColumnEntry<NoInfer<TValue>, TContext>>>, TContext> & { data?: never; load?: never }

export type LookupInputBaseProps<TValue extends object, TContext extends object = Readonly<Record<string, unknown>>> = {
  variant?: FieldVariant
  table: LookupTable<TValue, TContext>
  context?: TContext
  loadDetail?: Load<RecordLoadContext & { id: RecordIdentity }, RecordResult<TValue>>
  searchParameters?: Record<string, unknown>
  namespace?: QueryNamespace
  view?: string; multi?: boolean; pick?: string; placeholder?: string
  field?: string; label?: string; helperMessage?: string; error?: string; disabled?: boolean; required?: boolean
}

export type LookupInputSource<TValue extends object> =
  | { data: readonly TValue[]; load?: never; source?: never }
  | { data?: never; load: Load<CollectionLoadContext, CollectionResult<TValue>>; source?: never }
  | { data?: never; load?: never; source: Source<CollectionLoadContext, CollectionResult<TValue>> }

export type LookupInputProps<TValue extends object, TContext extends object = Readonly<Record<string, unknown>>> =
  LookupInputBaseProps<TValue, TContext> & LookupInputSource<TValue>
