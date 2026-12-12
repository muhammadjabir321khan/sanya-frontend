import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests against a real API and a production build of this app.
 *
 *   npm run build && npm run test:e2e
 *
 * The API (E2E_API_DIR, default ../SaniyaParts) runs with APP_ENV=e2e, which loads its .env.e2e:
 * a separate database (saniyaparts_e2e) that global-setup.ts wipes and seeds before every run.
 */
const API_DIR = process.env.E2E_API_DIR ?? '../SaniyaParts'
const API = 'http://127.0.0.1:8011'
const WEB = 'http://127.0.0.1:3011'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false, // the flows share one database and build on each other
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: WEB,
    locale: 'en-GB',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'php artisan serve --host=127.0.0.1 --port=8011',
      cwd: API_DIR,
      url: `${API}/up`,
      env: { APP_ENV: 'e2e' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'node .output/server/index.mjs',
      url: WEB,
      env: { PORT: '3011', HOST: '127.0.0.1', NUXT_PUBLIC_API_BASE: `${API}/api/v1` },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
