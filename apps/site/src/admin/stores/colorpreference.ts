import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

type ColorMode = 'light' | 'dark'

const value = ref<ColorMode>(document.documentElement.classList.contains('dark') ? 'dark' : 'light')

watch(
  value,
  (newValue) => {
    document.documentElement.className = newValue
  },
  { immediate: true }
)

export const useColorPreference = defineStore('colorPreference', () => {
  function set(mode: ColorMode) {
    value.value = mode
    localStorage.setItem('colorPreference', JSON.stringify(mode))
  }

  function toggle() {
    set(value.value === 'light' ? 'dark' : 'light')
  }

  return { value, set, toggle }
})
