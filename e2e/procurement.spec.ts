import { expect, test, type Page } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

/**
 * Advanced procurement (roadmap A12): a preferred supplier, a repeating request template, and a
 * price the supplier agreed with the garage. The spec tidies up after itself (cart line, agreed
 * price) so later specs see normal prices.
 */
test.describe.configure({ mode: 'serial', timeout: 150_000 }) // long flows on the single-threaded test server

function confirmNextDialog(page: Page) {
  page.once('dialog', (dialog) => dialog.accept())
}

test('a garage marks its supplier as preferred and keeps a repeating request template', async ({ page }) => {
  await login(page, GARAGE)

  // Save the supplier from its profile, then mark it preferred.
  await visit(page, '/products?q=E2E')
  await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(page)
  const profile = await page.locator('a[href^="/suppliers/e2e-auto-spares"]').first().getAttribute('href')
  await visit(page, profile!)
  await page.getByRole('button', { name: 'Save supplier' }).click()
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible()
  await visit(page, '/garage/saved?tab=suppliers')
  await page.waitForLoadState('networkidle') // the page reloads the list on the client before it is interactive
  const prefer = page.getByRole('button', { name: 'Preferred supplier: E2E Auto Spares' })
  await expect(prefer).toHaveAttribute('aria-pressed', 'false')
  await prefer.click()
  await expect(prefer).toHaveAttribute('aria-pressed', 'true')
  await expect(prefer).toHaveText('Preferred')

  // A new request can now go to preferred suppliers only.
  await visit(page, '/garage/rfqs/new')
  const vehicle = page.getByLabel('From your garage')
  await vehicle.selectOption(await vehicle.getByRole('option', { name: /^E2E Camry · / }).getAttribute('value') ?? '')
  await page.getByLabel('Part name').fill('Engine oil 5W-30')
  await page.getByRole('radio', { name: /Only my preferred suppliers/ }).check()
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Draft request' })).toBeVisible()
  await expect(page.getByRole('radio', { name: /Only my preferred suppliers/ })).toBeChecked()

  // Keep it as a weekly template; the draft itself is deleted.
  await page.getByRole('button', { name: 'Save as template' }).click()
  await page.getByLabel('Template name').fill('Weekly oil')
  await page.getByLabel('Repeat').selectOption({ label: 'Every week' })
  await page.getByRole('button', { name: 'Save template' }).click()
  await expect(page.getByText('Template “Weekly oil” saved.')).toBeVisible()
  confirmNextDialog(page)
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/garage\/rfqs$/)

  await page.getByRole('link', { name: 'Request templates' }).click()
  const card = page.locator('li.card').filter({ hasText: 'Weekly oil' })
  await expect(card).toContainText('1 × Engine oil 5W-30')
  await expect(card).toContainText('Only my preferred suppliers')
  await expect(card.getByLabel('Repeat')).toHaveValue('weekly')
  await expect(card).toContainText(/Next draft /)
  await page.screenshot({ path: 'test-results/rfq-templates.png', fullPage: true })

  // Using it makes a draft to check and send; nothing is sent on its own.
  await card.getByRole('button', { name: 'Make a draft' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Draft request' })).toBeVisible()
  await expect(page.getByLabel('Part name')).toHaveValue('Engine oil 5W-30')
  confirmNextDialog(page)
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/garage\/rfqs$/)
})

test('a supplier agrees a price with the garage and the garage pays it in the cart', async ({ page, browser }) => {
  await login(page, SUPPLIER)
  await visit(page, '/supplier/agreed-prices')
  await page.getByRole('button', { name: 'Agree a price' }).click()
  await page.getByLabel('Customer', { exact: true }).selectOption({ label: 'E2E Garage' })
  await page.getByLabel('Product', { exact: true }).fill('E2E Front')
  await page.getByRole('combobox', { name: 'Product' }).selectOption({ index: 1 })
  await page.getByLabel('Agreed price (AED, VAT included)').fill('150')
  await page.getByRole('button', { name: 'Save price' }).click()
  await expect(page.getByText('Agreed price saved.')).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: 'E2E Garage' })
  await expect(row).toContainText('E2E Front brake pads')
  await expect(row).toContainText('AED 150.00')
  await page.screenshot({ path: 'test-results/agreed-prices.png', fullPage: true })

  // The garage sees the price on its saved page and pays it in the cart.
  const garage = await browser.newPage()
  await login(garage, GARAGE)
  await visit(garage, '/garage/saved?tab=prices')
  await expect(garage.getByRole('row').filter({ hasText: 'E2E Front brake pads' })).toContainText('AED 150.00')
  await visit(garage, '/products?q=E2E')
  await garage.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(garage)
  await garage.getByRole('button', { name: 'Add to cart' }).click()
  await expect(garage.getByRole('link', { name: 'View cart' })).toBeVisible()
  await visit(garage, '/cart')
  await expect(garage.getByText('Your agreed price')).toBeVisible()
  await expect(garage.getByText(/1 × AED 150\.00/)).toBeVisible()
  await garage.getByRole('button', { name: 'Remove' }).first().click()
  await expect(garage.getByText('Your agreed price')).toHaveCount(0)
  await garage.close()

  // Tidy up: later specs expect the normal price.
  confirmNextDialog(page)
  await row.getByRole('button', { name: /Remove the price for E2E Garage/ }).click()
  await expect(page.getByRole('row').filter({ hasText: 'E2E Garage' })).toHaveCount(0)
})
