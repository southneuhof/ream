import { createApp } from 'vue'
import { FrameworkPlugin, type FrameworkPluginOptions } from '../../plugin'

export function withApp<T>(setup: () => T, options: FrameworkPluginOptions = {}) {
  let result!: T
  const app = createApp({
    setup() {
      result = setup()
      return () => null
    },
  }).use(FrameworkPlugin, options)
  const errors: unknown[] = []
  app.config.errorHandler = (error) => { errors.push(error) }
  try {
    app.mount(document.createElement('div'))
    if (errors.length) {
      app.unmount()
      throw errors[0]
    }
  } finally {
    app.config.errorHandler = undefined
  }
  return { result, app }
}
