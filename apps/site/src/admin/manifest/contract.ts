export type NavigationIcon = 'home' | 'inbox' | 'folder' | 'settings' | 'bar-chart' | 'line-chart' | 'pie-chart' | 'dashboard' | 'file-list-3' | 'file-copy-2'
export type NavigationSeparator = { separator: string }
type NavigationSearch = { aliases?: readonly string[] }
export type NavigationAction = NavigationSearch & { action: { permission: string | null; to?: { name: string; params?: Record<string, string> } }; title: string; icon: NavigationIcon }
export type NavigationDirect = NavigationSearch & { to: { name: string; params?: Record<string, string> }; permission: string | null; title: string; icon: NavigationIcon }
export type NavigationEntry = NavigationSeparator | NavigationAction | NavigationDirect
export type NavigationModule = {
  name: string
  title: string
  icon: NavigationIcon
  description?: string
} & ({ kind: 'module'; routes: readonly NavigationEntry[] } | { kind: 'standalone'; routes: readonly [NavigationDirect] })
export function defineNavigation<const TNavigation extends readonly NavigationModule[]>(navigation: TNavigation): TNavigation {
  return navigation
}
