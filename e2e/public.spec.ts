import { expect, test } from '@playwright/test'
import { visit } from './support'

test.describe('public marketplace (guest)', () => {
  test('home page loads', async ({ page }) => {
    await visit(page, '/')
    await expect(page.getByRole('heading', { level: 1, name: 'Source auto parts from trusted suppliers' })).toBeVisible()
    await expect(page.getByRole('searchbox', { name: 'Search' })).toBeVisible()
  })

  test('search finds the seeded listing and its product page shows price and supplier', async ({ page }) => {
    await visit(page, '/')
    await page.getByRole('searchbox', { name: 'Search' }).fill('brake pads')
    await page.getByRole('button', { name: 'Search' }).click()

    await expect(page).toHaveURL(/\/products\?q=brake/)
    const card = page.getByRole('link', { name: /E2E Front brake pads/ })
    await expect(card).toBeVisible()
    await expect(card).toContainText('AED 180.00')
    await expect(card).toContainText('E2E Auto Spares')

    await card.click()
    await expect(page).toHaveURL(/\/products\/[^/?]+$/)
    await expect(page.getByRole('heading', { level: 1, name: 'E2E Front brake pads' })).toBeVisible()
    await expect(page.getByText('AED 180.00', { exact: true })).toBeVisible()
    const seller = page.getByRole('link', { name: /Sold by/ })
    await expect(seller).toContainText('E2E Auto Spares')
  })

  test('browsing the category lists the seeded listing', async ({ page }) => {
    await visit(page, '/products?category=brake-pads')
    await expect(page.getByRole('heading', { level: 1, name: 'Brake pads & shoes' })).toBeVisible()
    await expect(page.getByRole('link', { name: /E2E Front brake pads/ })).toBeVisible()
  })

  test('the garage portal redirects a guest to the login page', async ({ page }) => {
    await page.goto('/garage')
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)garage$/)
    await expect(page.locator('#login')).toBeVisible()
  })
})
