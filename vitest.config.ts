import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __APP_VERSION__: '"0.0.0-test"', __STORE__: '"github"' },
  test: { environment: 'node' },
})
