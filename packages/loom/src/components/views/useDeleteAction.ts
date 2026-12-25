import { isCancelledError } from '@tanstack/vue-query'
import { onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
import { toast } from 'vue-sonner'
import { WriteRefreshError, type SubmitError } from '../../contracts'
import { WRITE_REFRESH_WARNING } from '../../forms/writeRecovery'
import { normalizeWriteError, useFrameworkAdapters } from '../../runtime'
import type { ListViewDeleteState } from './contracts'

type Outcome = { error?: Readonly<SubmitError>; refreshing?: boolean }

export function useDeleteAction<TRecord extends object>(options: {
  scope: readonly (() => unknown)[]
  key: (record: TRecord) => string | undefined
  action: () => ((record: TRecord) => Promise<unknown>) | undefined
  readReady?: () => boolean
}) {
  const { data } = useFrameworkAdapters()
  const outcomes = shallowReactive(new Map<string, Outcome>())
  const openKey = ref<string>()
  const revision = ref(0)
  watch(options.scope, () => { revision.value++; openKey.value = undefined }, { flush: 'sync' })
  onBeforeUnmount(() => { revision.value++; outcomes.clear() })

  async function retryRefresh(key: string, outcome: Outcome, error: WriteRefreshError, version: number) {
    if (version !== revision.value || outcome.refreshing || outcomes.get(key) !== outcome) return
    const running = { error, refreshing: true }
    outcomes.set(key, running)
    try {
      await error.refresh()
      if (outcomes.get(key) === running) version === revision.value ? outcomes.delete(key) : outcomes.set(key, outcome)
    } catch (cause) {
      if (outcomes.get(key) !== running) return
      const canceled = isCancelledError(cause)
      version === revision.value && canceled && options.readReady?.() ? outcomes.delete(key) : outcomes.set(key, outcome)
      if (version === revision.value && !canceled) toast.warning(WRITE_REFRESH_WARNING)
    }
  }

  function state(key: string | undefined): ListViewDeleteState {
    const outcome = key === undefined ? undefined : outcomes.get(key)
    const error = outcome?.error
    const pending = !!outcome && !error
    if (key === undefined || !error) return { disabled: pending, pending }
    const version = revision.value
    const refresh = error instanceof WriteRefreshError ? () => retryRefresh(key, outcome, error, version) : undefined
    return { disabled: true, pending, error, refreshing: outcome.refreshing, refresh }
  }

  async function run(record: TRecord) {
    const key = options.key(record)
    const action = options.action()
    if (key === undefined || !action) throw new Error('No delete action is available.')
    const existing = outcomes.get(key)
    if (existing) throw existing.error ?? new Error('A delete request is already in progress.')
    const pending = {}
    const owns = () => outcomes.get(key) === pending
    outcomes.set(key, pending)
    try {
      return await action(record)
    } catch (cause) {
      const error = normalizeWriteError(cause, data.normalizeError)
      if (owns() && error.postWrite) outcomes.set(key, { error })
      throw error
    } finally {
      if (owns()) outcomes.delete(key)
    }
  }

  const setOpen = (key: string | undefined, open: boolean) => {
    if (key !== undefined && (open || openKey.value === key)) openKey.value = open ? key : undefined
  }

  async function confirm(record: TRecord, key: string | undefined) {
    const action = options.action()
    if (key === undefined || openKey.value !== key || !action || outcomes.has(key)) return false
    const version = revision.value
    const current = () => version === revision.value && options.action() === action
    try {
      await run(record)
    } catch (cause) {
      if (!current()) return false
      const error = cause as SubmitError
      if (error instanceof WriteRefreshError) { setOpen(key, false); toast.warning(WRITE_REFRESH_WARNING) }
      else if (!error.postWrite) toast.error(error.message)
      return false
    }
    if (!current()) return false
    setOpen(key, false)
    toast.success('Record deleted.')
    return true
  }
  return { state, run, confirm, setOpen, openKey, revision }
}
