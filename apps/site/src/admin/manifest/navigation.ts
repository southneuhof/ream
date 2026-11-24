import { defineNavigation, type NavigationDirect, type NavigationEntry, type NavigationIcon, type NavigationModule } from './contract'
import { masterEntries, masterPermission, type PieceSection } from '../master-data'

export const dashboardReports = {
  search: { to: { name: 'analytics-search' }, permission: 'analytics.search.read', title: 'Search Performance', icon: 'line-chart' },
  acquisition: { to: { name: 'analytics-acquisition' }, permission: 'analytics.acquisition.read', title: 'Acquisition & Conversions', icon: 'pie-chart' },
} as const satisfies Record<string, NavigationDirect>

function pieceLinks(section: PieceSection): NavigationDirect[] {
  return masterEntries.filter(entry => entry.section === section).map(({ kind, title }) => ({
    to: { name: kind }, permission: masterPermission, title, icon: 'folder',
  }))
}

export const navigation = defineNavigation([
  { kind: 'module', name: 'dashboard', title: 'Dashboard', icon: 'dashboard', routes: Object.values(dashboardReports) },
  { kind: 'standalone', name: 'pages', title: 'Pages', icon: 'file-copy-2', routes: [
    { to: { name: 'pages' }, permission: 'pages.read', title: 'Pages', icon: 'file-copy-2' },
  ] },
  { kind: 'module', name: 'editorial', title: 'Editorial', icon: 'file-list-3', routes: pieceLinks('editorial') },
  { kind: 'module', name: 'masters', title: 'Masters', icon: 'folder', routes: pieceLinks('masters') },
  { kind: 'module', name: 'settings', title: 'Settings', icon: 'settings', routes: [
    { to: { name: 'accounts' }, permission: 'accounts.manage', title: 'Accounts', icon: 'folder' },
    { to: { name: 'roles' }, permission: 'accounts.manage', title: 'Roles', icon: 'folder' },
  ] },
] as const satisfies readonly NavigationModule[])

export type VisibleNavigationRoute = { name: string; to: NavigationDirect['to']; title: string; icon: NavigationIcon; aliases?: readonly string[] }
export type VisibleNavigationEntry = { separator: true; name: string } | VisibleNavigationRoute
export type VisibleNavigationModule = Omit<(typeof navigation)[number], 'routes'> & { routes: VisibleNavigationEntry[] }

export function visibleNavigation(allows: (permission: string) => boolean): VisibleNavigationModule[] {
  return navigation.flatMap((module) => {
    const routes: VisibleNavigationEntry[] = []
    const entries: readonly NavigationEntry[] = module.routes
    for (const entry of entries) {
      if ('separator' in entry) {
        if (routes.length && !('separator' in routes.at(-1)!)) routes.push({ separator: true, name: entry.separator })
        continue
      }
      if (!('to' in entry)) continue
      const permission: string | null = entry.permission
      if (permission !== null && !allows(permission)) continue
      const to = entry.to
      const aliases = entry.aliases
      routes.push({ name: to.name, to, title: entry.title, icon: entry.icon, ...(aliases ? { aliases } : {}) })
    }
    if (routes.at(-1) && 'separator' in routes.at(-1)!) routes.pop()
    return routes.length ? [{ ...module, routes }] : []
  })
}

export function matchesNavigationPath(path: string, entryPath: string) {
  return path === entryPath || path.startsWith(`${entryPath}/`)
}

export function activeNavigationEntry(
  path: string,
  resolve: (to: VisibleNavigationRoute['to']) => { path: string },
  modules: readonly VisibleNavigationModule[]
): { module: VisibleNavigationModule; entry: VisibleNavigationRoute } | undefined {
  let match: { module: VisibleNavigationModule; entry: VisibleNavigationRoute; pathLength: number } | undefined
  for (const module of modules) {
    for (const entry of module.routes) {
      if ('separator' in entry) continue
      const entryPath = resolve(entry.to).path
      if (matchesNavigationPath(path, entryPath) && (!match || entryPath.length > match.pathLength)) {
        match = { module, entry, pathLength: entryPath.length }
      }
    }
  }
  return match ? { module: match.module, entry: match.entry } : undefined
}

export function activeNavigationModule(path: string, resolve: (to: VisibleNavigationRoute['to']) => { path: string }, allows: (permission: string) => boolean): string | undefined {
  return activeNavigationEntry(path, resolve, visibleNavigation(allows))?.module.name
}
