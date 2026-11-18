import { useLoader } from '@southneuhof/loom'
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from './apostrophe/actions'

export function useContentLocale() {
  const route = useRoute()
  const router = useRouter()
  const { data: configuration, error: localeError } = useLoader({
    key: ['carta', 'content-locales'],
    context: {},
    load: ({ signal }) => api.locales(signal),
  })
  const locale = computed(() => {
    const name = route.query.aposLocale ?? configuration.value?.defaultLocale
    return configuration.value?.locales.find(locale => locale.name === name)
  })
  const locales = computed(() => configuration.value?.locales ?? [])

  watch([configuration, () => route.query.aposLocale], ([config, name]) => {
    if (!config || name === undefined || config.locales.some(locale => locale.name === name)) return
    void router.replace({ query: { ...route.query, aposLocale: undefined } })
  }, { immediate: true })

  function localeQuery(name: string) {
    return { aposLocale: name === configuration.value?.defaultLocale ? undefined : name }
  }

  function changeLocale(name: string) {
    void router.push({ query: { ...route.query, ...localeQuery(name) } })
  }

  return { locale, defaultLocale: computed(() => configuration.value?.defaultLocale), locales, localeError, localeQuery, changeLocale }
}
