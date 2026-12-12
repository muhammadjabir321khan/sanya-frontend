import { expect, test } from '@playwright/test'
import { SUPPLIER, login, visit } from './support'

/** Warehouse management (roadmap A6): bins and reorder levels, moving stock to a branch, a stock count. */
test.describe.serial('warehouse', () => {
  const part = /E2E Front brake pads/

  test('supplier sets a bin and reorder level and sees the reorder alert', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, '/supplier/warehouse')
    const row = page.getByRole('row', { name: part })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Main location')
    await row.getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Bin / shelf').fill('A-03-2')
    await page.getByLabel('Reorder at').fill('100000')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Saved.', { exact: true })).toBeVisible()
    await expect(row).toContainText('A-03-2')
    await expect(row).toContainText('Reorder')
    await expect(page.getByText('Needs reorder (1)')).toBeVisible()
  })

  test('supplier adds a branch and moves stock to it', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, '/settings/branches')
    await page.getByRole('button', { name: 'Add branch' }).click()
    await page.getByLabel('Branch name').fill('E2E Deira')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('E2E Deira')).toBeVisible()

    await visit(page, '/supplier/warehouse')
    await page.getByRole('row', { name: part }).getByRole('button', { name: 'Move' }).click()
    await page.getByLabel('Move to').selectOption({ label: 'E2E Deira' })
    await page.getByLabel(/Quantity \(up to \d+\)/).fill('2')
    await page.locator('form').filter({ hasText: 'Move stock' }).getByRole('button', { name: 'Move' }).click()
    await expect(page.getByText('Moved 2 to E2E Deira.', { exact: true })).toBeVisible()
    const deira = page.getByRole('row', { name: part }).filter({ hasText: 'E2E Deira' })
    await expect(deira).toContainText(/Deira2of \d+ in total/)

    await page.getByRole('tab', { name: 'Moves' }).click()
    await expect(page.getByText('from Main location to E2E Deira')).toBeVisible()
  })

  test('supplier counts the branch and applies a difference with a reason', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, '/supplier/warehouse?view=counts')
    await page.getByLabel('Count at').selectOption({ label: 'E2E Deira' })
    await page.getByRole('button', { name: 'Start a count' }).click()
    await expect(page).toHaveURL(/\/supplier\/warehouse\/counts\/[^/]+$/)
    await expect(page.getByRole('heading', { name: /Stock count SC-/ })).toBeVisible()

    await page.getByLabel('Counted quantity of E2E Front brake pads').fill('1')
    await page.getByLabel('Reason for the difference on E2E Front brake pads').selectOption('damaged')
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: 'Apply count' }).click()
    await expect(page.getByText('The stock has been updated from the count.', { exact: true })).toBeVisible()
    await expect(page.getByText('Applied', { exact: true })).toBeVisible()

    await visit(page, '/supplier/warehouse')
    await expect(page.getByRole('row', { name: part }).filter({ hasText: 'E2E Deira' })).toContainText(/Deira1of \d+ in total/)
  })
})
