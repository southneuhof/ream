import type { App } from 'vue'
import { createPinia } from 'pinia'
import { createPageReadiness, FrameworkPlugin } from '@southneuhof/loom'
import type { DisplayRendererRegistriesInput } from '@southneuhof/loom/renderers'
import { router } from './router'
import { allows, session } from './session'
import { api } from './framework/apostrophe/actions'
import { createAssetAdapter } from './framework/apostrophe/assets'
import { createRouteQueryAdapter } from './framework/adapters/query/routeQuery'
import { useColorPreference } from './stores/colorpreference'
import AccountStatus from './components/AccountStatus.vue'

declare module '@southneuhof/loom/renderers' {
  interface DisplayRendererComponents {
    accountStatus: typeof AccountStatus
  }
}

export async function installAdminPanel(app: App) {
  const readiness = createPageReadiness(document.documentElement)
  readiness.begin()
  router.beforeEach(readiness.begin)
  router.afterEach(readiness.settle)
  router.onError(readiness.fail)

  app
    .use(createPinia())
    .use(FrameworkPlugin, {
      readiness,
      renderers: { display: { accountStatus: AccountStatus } satisfies DisplayRendererRegistriesInput },
      adapters: {
        principalKey: () => session.value?.account?.id,
        access: { allows: ({ permission }) => allows(permission) },
        assets: createAssetAdapter(api.assets),
        query: createRouteQueryAdapter(router),
        queryDefaults: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
        ui: { colorPreference: useColorPreference },
      },
      uiDefaults: { backLabel: 'Kembali' },
    })
    .use(router)

  await router.isReady()
}
