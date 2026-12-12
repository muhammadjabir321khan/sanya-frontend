import { expect, test } from '@playwright/test'
import { SUPPLIER, login, visit } from './support'

/** Catalogue matching (roadmap A10): the supplier links a listing to a suggested catalogue part. */
test('a supplier reviews catalogue suggestions and links a listing', async ({ page }) => {
  await login(page, SUPPLIER)
  await visit(page, '/supplier/inventory')
  await page.getByRole('link', { name: 'Catalogue matches' }).click()
  await expect(page).toHaveURL(/\/supplier\/inventory\/matches$/)

  await page.getByRole('button', { name: 'Look for matches' }).click()
  await expect(page.getByText('1 listing has suggestions to review.')).toBeVisible()
  const card = page.locator('article').filter({ hasText: 'E2E Front brake pads' })
  await expect(card).toContainText('Front brake pad set')
  await expect(card).toContainText('Same category')
  await page.screenshot({ path: 'test-results/catalogue-matches.png', fullPage: true })

  await card.getByRole('button', { name: 'Link E2E Front brake pads to Front brake pad set' }).click()
  await expect(page.getByText('E2E Front brake pads is linked to the catalogue.')).toBeVisible()
  await expect(page.locator('article').filter({ hasText: 'E2E Front brake pads' })).toHaveCount(0)
  await expect(page.getByText('Nothing to review', { exact: true })).toBeVisible()
})
