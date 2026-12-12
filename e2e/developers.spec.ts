import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/**
 * Public API and webhooks (roadmap B9). The garage owner (buyers get API access on any plan)
 * creates a key and sees it once, calls the API with it, adds a webhook endpoint and sends a test
 * event. The endpoint is on the reserved .invalid domain, so it never resolves and nothing outside
 * is contacted: the test delivery fails, as the page shows. The spec revokes the key and deletes
 * the endpoint so later specs see a normal state.
 */
test.describe.configure({ timeout: 120_000 })

test('an owner creates an API key and a webhook endpoint', async ({ page, request }) => {
  await login(page, GARAGE)
  await visit(page, '/settings/developers')
  await expect(page.getByRole('heading', { name: 'Developers', level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')

  // A key, shown once.
  const keys = page.getByRole('region', { name: 'API keys' })
  await keys.getByRole('button', { name: 'New key' }).click()
  await keys.getByLabel('Name').fill('E2E sync')
  await keys.getByRole('checkbox', { name: /orders:read/ }).check()
  await keys.getByRole('button', { name: 'Create key' }).click()
  const secret = page.getByTestId('revealed-secret')
  await expect(secret).toHaveText(/^sp_live_[A-Za-z0-9]{40}$/)
  const token = (await secret.textContent())!.trim()
  await expect(keys.getByText('E2E sync')).toBeVisible()
  await page.getByRole('button', { name: "I've saved it" }).click()
  await expect(secret).toHaveCount(0)

  // The key works against the API, within its scope only.
  const apiBase = 'http://127.0.0.1:8011/api/v1'
  const me = await request.get(`${apiBase}/ext/me`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  expect(me.status()).toBe(200)
  expect((await me.json()).data.key.scopes).toEqual(['orders:read'])
  const listings = await request.get(`${apiBase}/ext/listings`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  expect(listings.status()).toBe(403)

  // A webhook endpoint; its signing secret is shown once too.
  const hooks = page.getByRole('region', { name: 'Webhooks' })
  await hooks.getByRole('button', { name: 'Add endpoint' }).click()
  await hooks.getByLabel('Endpoint URL (https)').fill('https://hooks.example.invalid/saniyaparts')
  await hooks.getByRole('checkbox', { name: /quotation\.received/ }).check()
  await hooks.getByRole('button', { name: 'Add endpoint' }).click()
  await expect(secret).toHaveText(/^whsec_/)
  await page.getByRole('button', { name: "I've saved it" }).click()
  await expect(hooks.getByText('https://hooks.example.invalid/saniyaparts')).toBeVisible()

  await hooks.getByRole('button', { name: 'Send test event' }).click()
  await expect(hooks.getByRole('status')).toContainText('Not delivered')
  await hooks.getByRole('button', { name: 'Recent deliveries' }).click()
  await expect(hooks.getByRole('cell', { name: 'ping' })).toBeVisible()
  await page.screenshot({ path: 'test-results/developers.png', fullPage: true })

  // Clean up.
  page.on('dialog', d => d.accept())
  await hooks.getByRole('button', { name: 'Delete endpoint https://hooks.example.invalid/saniyaparts' }).click()
  await expect(hooks.getByText('No endpoints yet.')).toBeVisible()
  await keys.getByRole('button', { name: 'Revoke key E2E sync' }).click()
  await expect(keys.getByText('Revoked')).toBeVisible()
  const after = await request.get(`${apiBase}/ext/me`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  expect(after.status()).toBe(401)
})

test('the developer documentation is public', async ({ page }) => {
  await page.context().clearCookies()
  await visit(page, '/developers')
  await expect(page.getByRole('heading', { name: 'SaniyaParts API', level: 1 })).toBeVisible()
  await expect(page.getByRole('cell', { name: '/listings/stock' })).toBeVisible()
  await expect(page.getByText(/HMAC-SHA256/).first()).toBeVisible()
})
