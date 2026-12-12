import type { App } from 'vue'
import { isCancelledError, type Query, type QueryCache, type QueryClient } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import type { DataAdapter } from '../adapters/projectAdapters'

export const readFailureFeedbackMetaKey = 'loomReadFailureFeedback'
type Feedback = { apps: number; unsubscribe?: () => void; suppressed: Map<Query, number> }
const feedback = new WeakMap<QueryCache, Feedback>()

function stateFor(cache: QueryCache) {
  let state = feedback.get(cache)
  if (!state) feedback.set(cache, state = { apps: 0, suppressed: new Map() })
  return state
}

export function installReadFailureFeedback(app: App, client: QueryClient): void {
  const cache = client.getQueryCache()
  const state = stateFor(cache)
  state.apps++
  state.unsubscribe ??= cache.subscribe(event => {
    if (event.type !== 'updated' || event.action.type !== 'error') return
    const { query, action: { error } } = event
    if (isCancelledError(error) || !query.isActive() || query.isStatic() || state.suppressed.has(query)) return
    const normalize = query.meta?.[readFailureFeedbackMetaKey] as DataAdapter['normalizeError'] | undefined
    if (typeof normalize === 'function') toast.error(normalize(error).message)
  })
  app.onUnmount(() => {
    if (--state.apps !== 0) return
    state.unsubscribe?.()
    state.unsubscribe = undefined
  })
}

export async function withWriteRefreshFeedbackSuppressed<T>(client: QueryClient, queries: readonly Query[], refresh: () => Promise<T>): Promise<T> {
  const { suppressed } = stateFor(client.getQueryCache())
  for (const query of queries) suppressed.set(query, (suppressed.get(query) ?? 0) + 1)
  try {
    return await refresh()
  } finally {
    for (const query of queries) {
      const count = suppressed.get(query)!
      if (count === 1) suppressed.delete(query)
      else suppressed.set(query, count - 1)
    }
  }
}
