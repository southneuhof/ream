import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  test: {
    css: false,
    environment: 'jsdom',
    experimental: {
      fsModuleCache: true,
      fsModuleCachePath: fileURLToPath(new URL('./node_modules/.cache/vitest', import.meta.url)),
    },
    isolate: false,
    fileParallelism: false,
    pool: 'threads',
    testTimeout: 30000,
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.spec.ts'],
    exclude: ['src/**/*.browser.spec.ts'],
  },
})
