import { hasInjectionContext, inject, type InjectionKey } from 'vue'
import type { QueryClient } from '@tanstack/vue-query'
import { resolveFrameworkAdapters, type FrameworkAdaptersInput, type ResolvedFrameworkAdapters } from './projectAdapters'
import { createFrameworkQueryClient } from '../query/client'

export interface ResourceRuntime {
  readonly adapters: ResolvedFrameworkAdapters
  readonly queryClient: QueryClient
}

export const resourceRuntimeKey: InjectionKey<ResourceRuntime> = Symbol()

export function createResourceRuntime(options: { adapters?: FrameworkAdaptersInput; queryClient?: QueryClient } = {}): ResourceRuntime {
  const { adapters, queryClient } = options
  return { adapters: resolveFrameworkAdapters(adapters), queryClient: queryClient ?? createFrameworkQueryClient(adapters?.queryDefaults) }
}

export function useResourceRuntime(): ResourceRuntime {
  const runtime = hasInjectionContext() ? inject(resourceRuntimeKey) : undefined
  if (!runtime) throw new Error('[loom] FrameworkPlugin is not installed.')
  return runtime
}
