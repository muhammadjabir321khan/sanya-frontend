import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/** Fleet maintenance (roadmap A8): add services, see what is due, get quotes, record a service. */
test('a garage plans services for its car, sees one overdue, gets quotes and records it done', async ({ page }) => {
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const sevenMonthsAgo = new Date()
  sevenMonthsAgo.setMonth(sevenMonthsAgo.getMonth() - 7)

  await login(page, GARAGE)
  await visit(page, '/garage/maintenance')
  await page.getByRole('button', { name: 'Add services' }).click()
  await expect(page.getByRole('checkbox', { name: /E2E Camry/ })).toBeChecked()
  await page.getByRole('checkbox', { name: /Engine oil and filter/ }).check()
  await page.getByRole('checkbox', { name: /^Battery/ }).check()
  await page.getByRole('button', { name: 'Add selected' }).click()
  await expect(page.getByText('2 services added.')).toBeVisible()

  const oil = page.getByRole('row', { name: /Engine oil and filter/ })
  await expect(oil).toContainText('Not recorded')
  await oil.getByRole('button', { name: 'Edit Engine oil and filter' }).click()
  await page.getByLabel('Last done on').fill(iso(sevenMonthsAgo))
  await page.getByLabel('Last done at (km)').fill('30000')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(oil).toContainText('Overdue')
  await expect(oil).toContainText('30,000 km')

  // One tap to quotes: the RFQ form opens with the car and the part.
  await oil.getByRole('link', { name: 'Get quotes' }).click()
  await expect(page).toHaveURL(/\/garage\/rfqs\/new\?/)
  await expect(page.getByLabel('Part name').first()).toHaveValue('Engine oil and filter')
  await page.goBack()
  await page.waitForURL(/\/garage\/maintenance/)

  await page.getByRole('row', { name: /Engine oil and filter/ }).getByRole('button', { name: 'Done' }).click()
  await page.getByLabel('Odometer (km)').fill('41000')
  await page.getByLabel('Cost (AED, optional)').fill('240')
  await page.getByRole('button', { name: 'Record service' }).click()
  await expect(page.getByText(/Engine oil and filter recorded for E2E Camry/)).toBeVisible()
  await expect(page.getByRole('row', { name: /Engine oil and filter/ })).toHaveCount(0) // up to date: left the "needs attention" list

  await page.getByRole('tab', { name: /All services/ }).click()
  await expect(page.getByRole('row', { name: /Engine oil and filter/ })).toContainText('Up to date')
  await page.getByRole('tab', { name: /Services done/ }).click()
  await expect(page.getByRole('row', { name: /Engine oil and filter/ })).toContainText('41,000 km')
  await page.screenshot({ path: 'test-results/maintenance-history.png', fullPage: true })
})
