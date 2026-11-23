import { adminPath } from '@carta/contracts'
import type { App } from 'vue'

export default async function setupVue(app: App) {
  if (typeof window === 'undefined') return
  const { pathname } = window.location
  if (pathname !== adminPath && !pathname.startsWith(adminPath + '/')) return
  const { installAdminPanel } = await import('./main')
  await installAdminPanel(app)
}
