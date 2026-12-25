import { isCancelledError } from '@tanstack/vue-query'
import { ref, shallowRef, watch, type Ref } from 'vue'
import { toast } from 'vue-sonner'
import { WriteRefreshError, type SubmitError } from '../contracts'

export const WRITE_REFRESH_WARNING = 'Changes saved. Could not refresh the data.'

export function useWriteRecovery(target?: Ref<string>) {
  const error = shallowRef<SubmitError>()
  const recovering = ref(false)
  let active: { error: WriteRefreshError; token?: string; promise: Promise<void> } | undefined
  let generation = 0
  let alive = true
  const reset = () => { generation += 1; error.value = undefined; recovering.value = false; active = undefined }
  if (target) watch(target, reset)

  function retry(onResolved?: () => Promise<void> | void): Promise<void> {
    const current = error.value
    if (!(current instanceof WriteRefreshError)) return Promise.resolve()
    const token = target?.value
    if (active?.error === current && active.token === token) return active.promise
    const owner = generation
    const stillCurrent = () => alive && generation === owner && target?.value === token && error.value === current
    recovering.value = true
    const promise = Promise.resolve().then(current.refresh).then(
      async () => { if (stillCurrent()) { error.value = undefined; await onResolved?.() } },
      (failure: unknown) => { if (stillCurrent() && !isCancelledError(failure)) toast.warning(WRITE_REFRESH_WARNING) },
    ).finally(() => { if (active?.promise === promise) { active = undefined; recovering.value = false } })
    active = { error: current, token, promise }
    return promise
  }
  return { error, recovering, retry, reset, dispose: () => { alive = false; active = undefined; recovering.value = false } }
}
