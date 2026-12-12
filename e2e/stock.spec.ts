import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/**
 * Stock and automated reordering (roadmap B4): a garage keeps brake pads on the shelf; using one
 * takes stock to the reorder point and the reorder lands in the cart for someone to check. The
 * spec tidies up (cart line, stock item) so later specs see a normal cart.
 */
test.describe.configure({ timeout: 150_000 }) // long flow on the single-threaded test server

test('a part falling to its reorder point is put in the cart, not ordered', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/garage/stock')
  await page.waitForLoadState('networkidle')

  await page.getByRole('button', { name: 'Add a part' }).click()
  await page.getByRole('searchbox', { name: 'Search the marketplace' }).fill('E2E Front')
  await page.getByRole('button', { name: /E2E Front brake pads · E2E Auto Spares/ }).click()
  await expect(page.getByLabel('Part name')).toHaveValue('E2E Front brake pads')
  await page.getByLabel('In stock now').fill('3')
  await page.getByLabel('Reorder when stock is at or below').fill('2')
  await page.getByLabel('Reorder quantity').fill('4')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()

  const row = page.getByRole('row').filter({ hasText: 'E2E Front brake pads' })
  await expect(row).toContainText('OK')
  await expect(row).toContainText('E2E Auto Spares')
  await expect(row).not.toContainText('no longer for sale')

  // One set used: stock is at the reorder point, so the reorder goes into the cart.
  await row.getByRole('button', { name: 'Update stock' }).click()
  await page.getByLabel('What happened').selectOption({ label: 'Used' })
  await page.getByLabel('How many').fill('1')
  await page.getByRole('button', { name: 'Update stock', exact: true }).first().click()
  await expect(page.getByRole('status').filter({ hasText: 'the reorder is ready for you to check' })).toBeVisible()
  await expect(row).toContainText('In the cart')
  await expect(page.getByText(/part\(s\) have a reorder ready to check/)).toBeVisible()
  await page.screenshot({ path: 'test-results/stock-reorder.png', fullPage: true })

  // The cart holds the reorder; nothing was ordered.
  await page.getByRole('link', { name: 'Open cart' }).click()
  await expect(page).toHaveURL(/\/cart$/)
  await expect(page.getByText('E2E Front brake pads').first()).toBeVisible()

  // Tidy up for later specs.
  await page.getByRole('button', { name: 'Remove' }).first().click()
  await visit(page, '/garage/stock')
  await page.waitForLoadState('networkidle')
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Edit E2E Front brake pads' }).click()
  await page.getByRole('button', { name: 'Remove from list' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'E2E Front brake pads' })).toHaveCount(0)
})
