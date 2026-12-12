export interface CollectionMeta {
  total?: number
  totalPage?: number
  page?: number
  pageSize?: number
}

export interface CollectionResult<TRecord extends object = Record<string, unknown>> {
  data: TRecord[]
  meta?: CollectionMeta
  context?: unknown
}

export type RecordResult<TRecord extends object = Record<string, unknown>> = TRecord | undefined

export interface SchemaIssue {
  path: readonly (string | number)[]
  message: string
  kind?: 'operational'
}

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
