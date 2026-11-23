import type { App } from 'vue'
import { createPinia } from 'pinia'
import { beginPageReadiness, FrameworkPlugin, markPageNavigationSettled, setPageReadinessError } from '@southneuhof/loom'
import VueTippy from 'vue-tippy'
import { router } from './router'
import { allows } from './session'
import { api } from './framework/apostrophe/actions'
import { createAssetAdapter } from './framework/apostrophe/assets'
import { createRouteQueryAdapter } from './framework/adapters/query/routeQuery'
import { useColorPreference } from './stores/colorpreference'

export async function installAdminPanel(app: App) {
  beginPageReadiness()
  router.beforeEach((to, from) => {
    if (to.path !== from.path) beginPageReadiness()
  })
  router.afterEach(() => markPageNavigationSettled())
  router.onError(error => setPageReadinessError(error))

  app
    .use(createPinia())
    .use(FrameworkPlugin, {
      adapters: {
        access: { allows: ({ permission }) => allows(permission) },
        assets: createAssetAdapter(api.assets),
        query: createRouteQueryAdapter(router),
        queryDefaults: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
        ui: { colorPreference: useColorPreference },
      },
      uiDefaults: { backLabel: 'Kembali' },
    })
    .use(VueTippy, { defaultProps: { placement: 'top', allowHTML: true } })
    .use(router)

  await router.isReady()
}
