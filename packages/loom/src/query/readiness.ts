import { inject, onScopeDispose, watch, type InjectionKey, type Ref } from 'vue'

type TrackedLoader = { loading: Readonly<Ref<boolean>>; error: Readonly<Ref<unknown>> }

export function createPageReadiness(element: HTMLElement) {
  const currentLoaders = new Set<TrackedLoader>()
  let settled = false
  let evaluation = 0

  function publish(state: 'loading' | 'ready' | 'error', error?: unknown) {
    element.dataset.pageState = state
    const message = error && typeof error === 'object' && 'message' in error ? error.message : undefined
    if (typeof message === 'string' && message) element.dataset.pageError = message
    else delete element.dataset.pageError
  }

  function evaluate(ready = false) {
    const current = [...currentLoaders]
    const error = current.find(loader => loader.error.value)?.error.value
    const loading = current.some(loader => loader.loading.value)
    if (!error && !loading && !ready) return false
    publish(error ? 'error' : loading ? 'loading' : 'ready', error)
    return true
  }

  function schedule() {
    const ticket = ++evaluation
    const current = () => settled && ticket === evaluation
    queueMicrotask(() => {
      if (!current() || evaluate()) return
      const finish = () => current() && evaluate(true)
      const view = element.ownerDocument.defaultView
      if (view?.requestAnimationFrame) view.requestAnimationFrame(() => view.requestAnimationFrame(finish))
      else setTimeout(finish, 0)
    })
  }

  return {
    begin() {
      currentLoaders.clear()
      settled = false
      evaluation++
      publish('loading')
    },
    settle() {
      settled = true
      schedule()
    },
    fail(error?: unknown) {
      evaluation++
      settled = true
      publish('error', error)
    },
    track(loading: TrackedLoader['loading'], error: TrackedLoader['error']) {
      const loader = { loading, error }
      currentLoaders.add(loader)
      watch([loading, error], ([pending, failure]) => {
        if (pending || failure) currentLoaders.add(loader)
        schedule()
      }, { immediate: true, flush: 'sync' })
      onScopeDispose(() => {
        currentLoaders.delete(loader)
        schedule()
      })
    },
  }
}

export const pageReadinessKey: InjectionKey<ReturnType<typeof createPageReadiness>> = Symbol()
export const usePageReadiness = () => inject(pageReadinessKey, undefined)
