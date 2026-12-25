import { hasInjectionContext, inject, type InjectionKey } from 'vue'
import type { QueryClient } from '@tanstack/vue-query'
import { isRecord, WriteRefreshError, type AccessAdapter, type SchemaIssue, type SubmitError } from './contracts'
import type { AssetAdapter } from './assets/index'
import type { QueryLocationAdapter, QueryValues } from './query/client'
import { createFrameworkQueryClient } from './query/client'

export interface DataAdapter { normalizeError: (error: unknown) => SubmitError }
export type UiAdapter = { colorPreference(): { value: 'light' | 'dark' } }
export type QueryRuntimeDefaults = { staleTime?: number; retry?: number; refetchOnWindowFocus?: boolean }
export interface FrameworkAdaptersInput {
  data?: Partial<DataAdapter>
  query?: QueryLocationAdapter
  access?: AccessAdapter
  principalKey?: () => string | number | undefined
  queryDefaults?: QueryRuntimeDefaults
  ui?: UiAdapter
  assets?: AssetAdapter
}
export type ResolvedFrameworkAdapters = Required<Pick<FrameworkAdaptersInput, 'query' | 'access' | 'ui'>> & {
  data: DataAdapter
  assets?: AssetAdapter
  principalKey?: FrameworkAdaptersInput['principalKey']
}

function isIssue(value: unknown): value is SchemaIssue {
  return isRecord(value) && typeof value.message === 'string' && Array.isArray(value.path)
    && value.path.every(part => typeof part === 'string' || typeof part === 'number')
    && (value.kind === undefined || value.kind === 'operational')
}

export const normalizeWriteError = (error: unknown, normalize: DataAdapter['normalizeError']): SubmitError =>
  error instanceof WriteRefreshError ? error : normalize(error)

export const defaultDataAdapter: DataAdapter = {
  normalizeError(error) {
    if (error instanceof WriteRefreshError) return error
    if (!isRecord(error) || typeof error.message !== 'string') return { message: 'Request failed.' }
    const { message, code, operation, retryable, postWrite, writeOutcome } = error
    const issues = Array.isArray(error.issues) ? error.issues.filter(isIssue) : []
    return {
      message,
      ...(typeof code === 'string' && { code }),
      ...(typeof operation === 'string' && { operation }),
      ...(typeof retryable === 'boolean' && { retryable }),
      ...(typeof postWrite === 'boolean' && { postWrite }),
      ...(writeOutcome === 'uncertain' && { writeOutcome }),
      ...(issues.length > 0 && { issues }),
    }
  },
}

export function createMemoryQueryLocationAdapter(): QueryLocationAdapter {
  const values = new Map<string, QueryValues>()
  const listeners = new Map<string, Set<(values: QueryValues) => void>>()
  return {
    read: namespace => ({ ...values.get(namespace) }),
    write(namespace, next) {
      values.set(namespace, { ...next })
      listeners.get(namespace)?.forEach(listener => listener({ ...next }))
    },
    watch(namespace, listener) {
      const group = listeners.get(namespace) ?? new Set()
      listeners.set(namespace, group.add(listener))
      return () => group.delete(listener)
    },
  }
}

export const defaultAccessAdapter: AccessAdapter = { allows: () => true }
const defaultUiAdapter: UiAdapter = { colorPreference: () => ({ value: 'light' }) }

export function resolveFrameworkAdapters({
  data, query = createMemoryQueryLocationAdapter(), access = defaultAccessAdapter, ui = defaultUiAdapter, assets, principalKey,
}: FrameworkAdaptersInput = {}): ResolvedFrameworkAdapters {
  return { data: { ...defaultDataAdapter, ...data }, query, access, ui, principalKey, ...(assets && { assets }) }
}

export interface ResourceRuntime {
  readonly adapters: ResolvedFrameworkAdapters
  readonly queryClient: QueryClient
}

export const resourceRuntimeKey: InjectionKey<ResourceRuntime> = Symbol.for('loom-runtime')

export function createResourceRuntime(options: { adapters?: FrameworkAdaptersInput; queryClient?: QueryClient } = {}): ResourceRuntime {
  const { adapters, queryClient } = options
  return { adapters: resolveFrameworkAdapters(adapters), queryClient: queryClient ?? createFrameworkQueryClient(adapters?.queryDefaults) }
}

export function useResourceRuntime(): ResourceRuntime {
  const runtime = hasInjectionContext() ? inject(resourceRuntimeKey) : undefined
  if (!runtime) throw new Error('[loom] FrameworkPlugin is not installed.')
  return runtime
}

export const useFrameworkAdapters = (): ResolvedFrameworkAdapters => useResourceRuntime().adapters
export const useFrameworkUi = (): UiAdapter => (hasInjectionContext() ? inject(resourceRuntimeKey, undefined)?.adapters.ui : undefined) ?? defaultUiAdapter
