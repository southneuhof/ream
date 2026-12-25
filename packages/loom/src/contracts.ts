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

export type Label = string | (() => string)
export type LabelDictionary = Readonly<Record<string, Label | undefined>>

export function resolveLabel(key: string, override?: Label | null, labels?: LabelDictionary): string {
  const dictionaryLabel = labels && Object.hasOwn(labels, key) ? labels[key] : undefined
  const label = override ?? dictionaryLabel ?? key
  return typeof label === 'function' ? label() : label
}

export type MaybePromise<T> = T | Promise<T>
export interface LoadSignalContext { signal?: AbortSignal }
export type Load<TContext, TResult> = (context: TContext) => MaybePromise<TResult>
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
export interface OptionLoadContext extends CollectionLoadContext<Record<string, never>> {}
export type OptionLoad<TOption extends object> = Load<OptionLoadContext, readonly TOption[] | CollectionResult<TOption>>
export interface RecordLoadContext<TIdentity extends RecordIdentity = RecordIdentity> extends LoadSignalContext {
  id?: TIdentity
  searchParameters?: Record<string, unknown>
}
export type RecordIdentityValue = string | number
export type RecordIdentity = RecordIdentityValue | Readonly<Record<string, RecordIdentityValue>>

export interface Coordinate { lat: number; lng: number }
export interface LocationPrediction { id: string; primaryText: string; secondaryText?: string }
export interface LocationOperations {
  autocomplete(context: { mapProvider?: 'google' | 'openstreetmap'; input: string; signal?: AbortSignal }): MaybePromise<readonly LocationPrediction[]>
  detail(context: { mapProvider?: 'google' | 'openstreetmap'; id: string; signal?: AbortSignal }): MaybePromise<Coordinate>
  mapConfig(context: { mapProvider?: 'google' | 'openstreetmap'; signal?: AbortSignal }): MaybePromise<{ apiKey: string }>
}

export interface UploadProgress { loaded: number; total?: number; percent?: number }
export interface UploadContext {
  destination?: string
  onProgress?: (progress: UploadProgress) => void
  signal?: AbortSignal
}
export type UploadOperation<TResult = unknown> = (file: File, context: UploadContext) => MaybePromise<TResult>

export interface CollectionMeta { total?: number; totalPage?: number; page?: number; pageSize?: number }
export interface CollectionResult<TRecord extends object = Record<string, unknown>> {
  data: TRecord[]
  meta?: CollectionMeta
  context?: unknown
}
export type RecordResult<TRecord extends object = Record<string, unknown>> = TRecord | undefined
export interface SchemaIssue { path: readonly (string | number)[]; message: string; kind?: 'operational' }
export interface SubmitError {
  message: string
  issues?: SchemaIssue[]
  code?: string
  operation?: string
  retryable?: boolean
  postWrite?: boolean
  writeOutcome?: 'uncertain' | 'confirmed'
}

export class WriteRefreshError<TResult = unknown> extends Error implements SubmitError {
  readonly code = 'RESOURCE_POST_WRITE_INVALIDATION_FAILED'
  readonly retryable = false
  readonly postWrite = true
  readonly writeOutcome = 'confirmed'

  constructor(
    readonly operation: string,
    resource: string,
    readonly result: TResult,
    readonly refresh: () => Promise<void>,
    cause: unknown,
  ) {
    super(`[loom][RESOURCE_POST_WRITE_INVALIDATION_FAILED] The ${operation} write for resource "${resource}" completed, but the data could not be refreshed. Cache invalidation failed after the server accepted the write.`, { cause })
    this.name = 'WriteRefreshError'
  }
}

type IsAny<TValue> = 0 extends 1 & TValue ? true : false
type ConcreteContext<TContext> = IsAny<TContext> extends true
  ? never
  : TContext extends object ? keyof TContext extends never ? never : TContext : never
type UnionToIntersection<TValue> = [TValue] extends [never]
  ? never
  : (TValue extends unknown ? (value: TValue) => void : never) extends (value: infer TIntersection) => void ? TIntersection : never
export type ContextRequirements<TContext> = UnionToIntersection<ConcreteContext<TContext>>
export type CallbackScopeContext<TEntry> = TEntry extends (...args: infer TArgs) => unknown
  ? TArgs extends [infer TActual]
    ? TActual extends { readonly context: infer TContext } ? TContext : never
    : never
  : never

export const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
