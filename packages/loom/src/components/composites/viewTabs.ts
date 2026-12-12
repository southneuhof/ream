import type { RouteLocationRaw } from 'vue-router'
import type { RemixIconName } from '../base/Icon.vue'

export interface ViewTabsItem {
  value: string
  label: string
  icon?: RemixIconName
  disabled?: boolean
  to?: never
}

export interface RoutedTabItem {
  to: RouteLocationRaw
  label: string
  icon?: RemixIconName
  permission?: string | null
  disabled?: boolean
  value?: never
}

interface ViewTabsAppearance {
  label: string
  compact?: boolean
  variant?: 'filled' | 'tonal'
  orientation?: 'horizontal' | 'vertical'
}

export type ViewTabsProps = ViewTabsAppearance & ({ items: readonly ViewTabsItem[]; modelValue: string; record?: never } | { items: readonly RoutedTabItem[]; modelValue?: never; record?: object })
