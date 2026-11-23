import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { storage } from '@southneuhof/utilities/storage'

type ColorMode = 'light' | 'dark'

const preferenceKey = 'colorPreference'
const stored = localStorage.getItem(preferenceKey)
const value = ref<ColorMode>(stored === 'dark' || stored === '"dark"' ? 'dark' : 'light')

watch(
  value,
  (newValue) => {
    document.documentElement.className = newValue
    storage.localStorage.set(preferenceKey, newValue)
  },
  { immediate: true }
)

export const useColorPreference = defineStore('colorPreference', () => {
  function set(mode: ColorMode) {
    value.value = mode
  }

  function toggle() {
    if (value.value === 'light') set('dark')
    else set('light')
  }

  return { value, set, toggle }
})
