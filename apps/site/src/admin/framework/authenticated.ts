import type { App } from 'vue'
import type { RouteLocationNormalized, Router } from 'vue-router'
import { createResourceRouteAccess, createResourceRuntime, FrameworkPlugin, type createPageReadiness } from '@southneuhof/loom'
import type { DisplayRendererRegistriesInput } from '@southneuhof/loom/renderers'
import { allows, session } from '../session'
import { accounts, pages, roles } from '../resources'
import { masters } from '../master-resources'
import { useColorPreference } from '../stores/colorpreference'
import AccountStatus from '../components/AccountStatus.vue'
import { api } from './apostrophe/actions'
import { createAssetAdapter } from './apostrophe/assets'
import { createRouteQueryAdapter } from './adapters/query/routeQuery'

declare module '@southneuhof/loom/renderers' {
  interface DisplayRendererComponents {
    accountStatus: typeof AccountStatus
  }
}

export function installAuthenticatedApp(app: App, router: Router, readiness: ReturnType<typeof createPageReadiness>) {
  const runtime = createResourceRuntime({
    adapters: {
      principalKey: () => session.value?.account?.id,
      access: { allows: ({ permission }) => allows(permission) },
      assets: createAssetAdapter(api.assets),
      query: createRouteQueryAdapter(router),
      queryDefaults: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
      ui: { colorPreference: useColorPreference },
    },
  })
  app.use(FrameworkPlugin, {
    runtime,
    readiness,
    renderers: { display: { accountStatus: AccountStatus } satisfies DisplayRendererRegistriesInput },
  })

  const evaluateRoute = createResourceRouteAccess([pages, accounts, roles, ...Object.values(masters)])
  return (to: RouteLocationNormalized) => {
    const allowed = typeof to.name === 'string' ? evaluateRoute(to.name, runtime.adapters.access) : undefined
    return allowed ?? (typeof to.meta.permission === 'string' && allows(to.meta.permission))
  }
}
