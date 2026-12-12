import type { Load, LoadSignalContext } from '../contracts/load'
import { normalizeQueryFilters } from '../query/keys'
import type { RawSchema } from '../schemas/contracts'

export interface Source<TContext extends LoadSignalContext, TResult, TQuery extends object = Record<string, unknown>> {
  readonly key: string
  readonly operation?: string
  readonly scope?: Readonly<Record<string, unknown>>
  readonly querySchema?: RawSchema<object, TQuery>
  readonly load: Load<TContext, TResult>
}

export function sourceScope(source?: Pick<Source<LoadSignalContext, unknown>, 'scope'>, scope?: Readonly<Record<string, unknown>>) {
  return normalizeQueryFilters({ ...source?.scope, ...scope })
}
