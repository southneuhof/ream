import { onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

type Sizes = Record<string, number>
type Channels = { visibility: () => boolean; sizing: () => boolean }

export function useTablePreferences(
  namespace: MaybeRefOrGetter<string | undefined>, fieldKeys: MaybeRefOrGetter<readonly string[]>,
  minWidth: MaybeRefOrGetter<number>, channels?: Channels,
) {
  const sizes = ref<Sizes>({})
  const visibleKeys = ref<string[]>([])
  const keys = () => toValue(fieldKeys)
  const signature = () => JSON.stringify(keys())
  const storageKey = (name: string, enabled = true) => {
    const scope = toValue(namespace)
    return enabled && scope && typeof window !== 'undefined' ? `is-framework:${scope}:table:${name}` : undefined
  }
  const sizeKey = () => storageKey('column-sizes', channels?.sizing())
  const visibleKey = () => storageKey('visible-columns', channels?.visibility())
  function read(key: string | undefined): Record<string, unknown> {
    try {
      const value: unknown = key && JSON.parse(localStorage.getItem(key) ?? 'null')
      if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
    } catch {}
    return {}
  }

  let pending: { timer: ReturnType<typeof setTimeout>; key: string; payload: string } | undefined
  function flush(write = true) {
    if (!pending) return
    clearTimeout(pending.timer)
    if (write) localStorage.setItem(pending.key, pending.payload)
    pending = undefined
  }

  watch([visibleKey, signature, () => channels?.visibility()], () => {
    flush()
    if (channels?.visibility() === false) return
    const { known, visible } = read(visibleKey())
    visibleKeys.value = Array.isArray(known) && Array.isArray(visible)
      ? keys().filter(key => !known.includes(key) || visible.includes(key)) : [...keys()]
  }, { immediate: true })
  watch([sizeKey, signature, () => toValue(minWidth), () => channels?.sizing()], () => {
    if (channels?.sizing() === false) return
    const stored = read(sizeKey())
    sizes.value = Object.fromEntries(keys().flatMap(key => {
      const width = stored[key]
      return typeof width === 'number' && Number.isFinite(width) && width >= toValue(minWidth) ? [[key, width]] : []
    }))
  }, { immediate: true })
  onBeforeUnmount(() => flush())

  return {
    sizes, visibleKeys,
    setVisible(next: readonly string[]) {
      visibleKeys.value = keys().filter(key => next.includes(key))
      const key = visibleKey()
      if (!key) return
      flush(pending?.key !== key)
      pending = { timer: setTimeout(flush, 200), key, payload: JSON.stringify({ known: keys(), visible: visibleKeys.value }) }
    },
    setSizes(next: Sizes) {
      sizes.value = next
      const key = sizeKey()
      if (key) localStorage.setItem(key, JSON.stringify(next))
    },
    resetColumns() {
      flush(false)
      for (const key of [sizeKey(), visibleKey()]) if (key) localStorage.removeItem(key)
      sizes.value = {}
      visibleKeys.value = [...keys()]
    },
  }
}
