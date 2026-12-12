export type MaybePromise<T> = T | Promise<T>

export interface LoadSignalContext {
  signal?: AbortSignal
}

export type Load<TContext, TResult> = (context: TContext) => MaybePromise<TResult>

export interface OptionLoadContext
  extends CollectionLoadContext<Record<string, never>> {}

export type OptionLoad<TOption extends object> =
  Load<OptionLoadContext, readonly TOption[] | import('./results').CollectionResult<TOption>>

export interface CollectionQuery extends Record<string, unknown> {
  page?: number
  pageSize?: number
  search?: string
  sort?: string
  order?: 'asc' | 'desc'
}

export interface CollectionLoadContext<TQuery = CollectionQuery> extends LoadSignalContext {
  query: TQuery
  searchParameters?: Record<string, unknown>
}

export interface RecordLoadContext<TIdentity extends RecordIdentity = RecordIdentity> extends LoadSignalContext {
  id?: TIdentity
  searchParameters?: Record<string, unknown>
}

export type RecordIdentityValue = string | number

export type RecordIdentity = RecordIdentityValue | Readonly<Record<string, RecordIdentityValue>>
