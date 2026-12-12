import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

/**
 * Group buying (roadmap B6). The supplier publishes a group price on its brake pads; the garage
 * finds it from the product page, joins, changes its quantity and leaves; the supplier then cancels
 * the deal (clean-up). Unlocking at the deadline is covered by the API tests (GroupBuyingTest).
 */
test.describe.configure({ timeout: 150_000 })

test('a supplier publishes a group deal; a garage joins, changes and leaves it', async ({ page, browser }) => {
  // Publish.
  await login(page, SUPPLIER)
  await visit(page, '/supplier/group-deals')
  const listing = page.getByLabel('Listing', { exact: true })
  await listing.selectOption({ label: await listing.locator('option', { hasText: 'E2E Front brake pads' }).innerText() })
  await page.getByLabel('Group price per part (AED, incl. VAT)', { exact: true }).fill('150')
  await expect(page.getByText('17% below today\'s price')).toBeVisible()
  await page.getByLabel('Target number', { exact: true }).fill('3')
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Group deal published.')).toBeVisible()
  const row = page.locator('li').filter({ hasText: 'E2E Front brake pads' })
  await expect(row).toContainText('0 of 3 parts committed')
  await expect(row).toContainText('Open')

  // The garage finds it from the product page and joins.
  const garage = await (await browser.newContext()).newPage()
  garage.on('dialog', (d) => d.accept())
  await login(garage, GARAGE)
  await visit(garage, '/products?q=E2E%20Front%20brake%20pads')
  await garage.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(garage)
  await garage.getByTestId('group-deal-link').click()
  await expect(garage).toHaveURL(/\/group-deals\/[0-9a-f-]{36}$/)
  await hydrated(garage)
  await expect(garage.getByText('0 of 3 parts committed')).toBeVisible()
  await garage.getByLabel('Quantity', { exact: true }).fill('2')
  await garage.getByRole('button', { name: 'Join the deal' }).click()
  await expect(garage.getByText('You are in. Nothing is ordered or charged unless the deal unlocks at the deadline.')).toBeVisible()
  await expect(garage.getByText('2 of 3 parts committed')).toBeVisible()
  await garage.getByLabel('Quantity', { exact: true }).fill('3')
  await garage.getByRole('button', { name: 'Update' }).click()
  await expect(garage.getByText('3 of 3 parts committed')).toBeVisible()
  await expect(garage.getByText(/Target met/)).toBeVisible()
  await garage.screenshot({ path: 'test-results/group-deal.png', fullPage: true })
  await garage.getByRole('button', { name: 'Leave the deal' }).click()
  await expect(garage.getByText('You have left this group deal.')).toBeVisible()
  await expect(garage.getByText('0 of 3 parts committed')).toBeVisible()

  // Public list.
  await visit(garage, '/group-deals')
  await expect(garage.getByRole('link', { name: /E2E Front brake pads/ })).toBeVisible()

  // Clean up: the supplier cancels.
  page.on('dialog', (d) => d.accept('E2E clean-up'))
  await page.reload()
  await hydrated(page)
  await row.getByRole('button', { name: 'Cancel deal' }).click()
  await expect(page.getByText('Group deal cancelled. Garages that joined have been told.')).toBeVisible()
  await expect(row).toContainText('Cancelled')
})
