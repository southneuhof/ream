import type { RouteLocationRaw } from 'vue-router'
import type { RemixIconName } from '../base/Icon.vue'

export interface ViewTabsItem<TValue extends string = string> { value: TValue; label: string; icon?: RemixIconName; disabled?: boolean; to?: never }
export interface RoutedTabItem { to: RouteLocationRaw; label: string; icon?: RemixIconName; permission?: string | null; disabled?: boolean; value?: never }

export type ViewTabsProps<TValue extends string = string> = {
  label: string; compact?: boolean; variant?: 'filled' | 'tonal'; orientation?: 'horizontal' | 'vertical'
} & ({ items: readonly ViewTabsItem<TValue>[]; modelValue: TValue; record?: never } | { items: readonly RoutedTabItem[]; modelValue?: never; record?: object })
