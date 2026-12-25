import type { App } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'
import { createPinia } from 'pinia'
import { createPageReadiness } from '@southneuhof/loom'
import { router } from './router'
import { refreshSession, session, sessionError } from './session'

export const readiness = createPageReadiness(document.documentElement)

export async function installAdminPanel(app: App) {
  readiness.begin()
  router.beforeEach(readiness.begin)
  router.afterEach(readiness.settle)
  router.onError(readiness.fail)

  app.use(createPinia())
  let authenticated: Promise<(to: RouteLocationNormalized) => boolean> | undefined
  router.beforeEach(async to => {
    if (!session.value) await refreshSession()
    if (sessionError.value) return
    if (to.name === 'auth-login') return session.value?.account ? { name: 'pages' } : undefined
    if (!session.value?.account) return { name: 'auth-login', query: { redirect: to.fullPath } }

    authenticated ??= import('./framework/authenticated').then(({ installAuthenticatedApp }) => installAuthenticatedApp(app, router, readiness))
    if ((await authenticated)(to)) return
    if (to.name !== 'pages') return { name: 'pages' }
    sessionError.value = new Error('No access to the Admin Panel.')
  })
  app.use(router)
  await router.isReady()
}
