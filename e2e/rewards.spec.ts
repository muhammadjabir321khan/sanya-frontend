import { expect, test } from '@playwright/test'
import { GARAGE, PASSWORD, hydrated, login, visit } from './support'

/**
 * Loyalty rewards (roadmap B5). The E2E garage starts with 250 welcome points. It takes a free
 * delivery voucher (200 points), uses it at checkout so the platform delivery fee is waived, then
 * cancels the order, which gives the voucher back.
 */
test.describe.configure({ timeout: 150_000 })

const API = 'http://127.0.0.1:8011/api/v1'

test('a garage takes a free delivery voucher with points and uses it at checkout', async ({ page, request }) => {
  page.on('dialog', (d) => d.accept())
  await login(page, GARAGE)
  await visit(page, '/rewards')
  await expect(page.getByRole('heading', { name: 'Rewards', level: 1 })).toBeVisible()
  await expect(page.getByTestId('reward-balance')).toHaveText('250')
  await expect(page.getByText('Welcome points')).toBeVisible()

  const card = page.locator('article').filter({ hasText: 'Free delivery' })
  await card.getByRole('button', { name: 'Use points' }).click()
  await expect(page.getByText('Free delivery voucher added. Choose it at checkout.')).toBeVisible()
  await expect(page.getByTestId('reward-balance')).toHaveText('50')
  await expect(page.locator('li').filter({ hasText: 'Free delivery' }).filter({ hasText: 'Ready to use' })).toBeVisible()
  await page.screenshot({ path: 'test-results/rewards.png', fullPage: true })

  // Checkout: one set (under the free-delivery threshold), delivered, with the voucher.
  await visit(page, '/products?q=E2E%20Front%20brake%20pads')
  await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(page)
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('link', { name: 'View cart' })).toBeVisible()
  await visit(page, '/cart')
  await page.getByRole('link', { name: 'Check out with this supplier' }).first().click()
  await expect(page).toHaveURL(/\/checkout\?supplier=/)
  await hydrated(page)
  await page.getByRole('radio', { name: /^Delivery/ }).check()
  const voucher = page.getByRole('checkbox', { name: /Use a free delivery voucher/ })
  await expect(voucher).toBeVisible()
  await voucher.check()
  await expect(page.getByText('Free (reward)')).toBeVisible()
  const address = page.getByLabel('Address', { exact: true })
  if (await address.isVisible().catch(() => false)) await address.fill('Workshop 9, Industrial Area 4')
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page).toHaveURL(/\/garage\/orders\/[^/]+$/)
  const orderId = new URL(page.url()).pathname.split('/').pop()!
  await expect(page.getByText('Free (reward)')).toBeVisible()

  await visit(page, '/rewards')
  await expect(page.locator('li').filter({ hasText: 'Free delivery' }).filter({ hasText: 'Used' })).toBeVisible()

  // Clean up: cancel the order; the voucher comes back.
  const res = await request.post(`${API}/auth/login`, { data: { login: GARAGE, password: PASSWORD }, headers: { Accept: 'application/json' } })
  const body = await res.json()
  const headers = { Accept: 'application/json', Authorization: `Bearer ${body.data.token}`, 'X-Company-Id': body.data.user.companies[0].id }
  const cancel = await request.post(`${API}/orders/${orderId}/cancel`, { headers, data: { reason: 'E2E clean-up' } })
  expect(cancel.ok(), await cancel.text()).toBeTruthy()
  await page.reload()
  await hydrated(page)
  await expect(page.locator('li').filter({ hasText: 'Free delivery' }).filter({ hasText: 'Ready to use' })).toBeVisible()
})
