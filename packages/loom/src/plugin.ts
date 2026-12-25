import type { Plugin } from 'vue'
import { VueQueryPlugin, type QueryClient } from '@tanstack/vue-query'
import { createResourceRuntime, resourceRuntimeKey, type FrameworkAdaptersInput, type ResourceRuntime } from './runtime'
import { installReadFailureFeedback } from './query/client'
import { pageReadinessKey, type createPageReadiness } from './query/client'
import { builtInFormRenderers } from './renderers/form'
import { createRendererRegistries, rendererRegistriesKey, type RendererRegistriesInput } from './renderers/registry'
import { createDisplayFormatters, displayFormattersKey, type DisplayFormatterOptions } from './display/formatters'
import { frameworkUiDefaultsKey, resolveFrameworkUiDefaults, type FrameworkUiDefaultsInput } from './defaults/uiDefaults'

export type FrameworkPluginOptions = (
  | { runtime: ResourceRuntime; adapters?: never; queryClient?: never }
  | { runtime?: never; adapters?: FrameworkAdaptersInput; queryClient?: QueryClient }
) & {
  readiness?: ReturnType<typeof createPageReadiness>
  renderers?: RendererRegistriesInput
  display?: DisplayFormatterOptions
  uiDefaults?: FrameworkUiDefaultsInput
}

export const FrameworkPlugin: Plugin<[options?: FrameworkPluginOptions]> = {
  install(app, options = {}) {
    const runtime = options.runtime ?? createResourceRuntime(options)
    app.provide(resourceRuntimeKey, runtime)
    if (options.readiness) app.provide(pageReadinessKey, options.readiness)
    app.provide(rendererRegistriesKey, createRendererRegistries({
      form: { ...builtInFormRenderers, ...options.renderers?.form },
      display: options.renderers?.display,
    }))
    app.provide(displayFormattersKey, createDisplayFormatters(options.display))
    app.provide(frameworkUiDefaultsKey, resolveFrameworkUiDefaults(options.uiDefaults))
    app.use(VueQueryPlugin, { queryClient: runtime.queryClient })
    installReadFailureFeedback(app, runtime.queryClient)
  },
}
