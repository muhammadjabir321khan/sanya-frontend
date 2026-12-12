import { defineVitestConfig } from '@nuxt/test-utils/config'

// Component tests run inside a Nuxt environment (auto-imports, i18n). E2E lives in e2e/ (Playwright).
export default defineVitestConfig({
  test: {
    environment: 'nuxt',
    include: ['test/**/*.test.ts'],
    environmentOptions: { nuxt: { domEnvironment: 'happy-dom' } },
  },
})
