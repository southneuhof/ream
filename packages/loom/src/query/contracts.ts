export type QueryNamespace = string

export type QueryValues = Record<string, unknown>

export interface QueryLocationAdapter {
  read: (namespace: QueryNamespace) => QueryValues
  write: (namespace: QueryNamespace, values: QueryValues) => void
  watch: (namespace: QueryNamespace, onChange: (values: QueryValues) => void) => () => void
}

export type QueryKey = readonly unknown[]
