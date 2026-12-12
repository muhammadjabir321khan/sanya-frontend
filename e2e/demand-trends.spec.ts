import { expect, test } from '@playwright/test'
import { SUPPLIER, login, visit } from './support'

/** Demand forecasting (roadmap A11): weekly trends and a 4-week forecast in Demand insights. */
test('a supplier sees weekly demand trends and a forecast for its categories', async ({ page }) => {
  await login(page, SUPPLIER)
  await visit(page, '/supplier/insights')

  const trends = page.getByTestId('demand-trends')
  await expect(trends.getByRole('heading', { name: 'Demand trends, last 12 weeks' })).toBeVisible()
  const card = trends.locator('li').filter({ has: page.getByRole('heading', { name: 'Brake pads', exact: false }) })
  await expect(card).toContainText(/Rising \d+%/)
  await expect(card).toContainText('19 in the last 4 weeks')
  await expect(card).toContainText(/Next 4 weeks: about \d+/)
  await expect(card.getByRole('img', { name: /weekly demand: 1, 1, 2, 1, 2, 2, 3, 2, 4, 4, 5, 6\./ })).toBeVisible()

  const row = trends.getByRole('row').filter({ hasText: '04465-E2E01' })
  await expect(row).toContainText('Front brake pad set')
  await expect(row).toContainText('8 searches, 0 requested')
  await expect(row).toContainText('Not listed')
  await page.screenshot({ path: 'test-results/demand-trends.png', fullPage: true })

  await row.getByRole('link', { name: 'List this part' }).click()
  await expect(page).toHaveURL(/\/supplier\/inventory\/new\?.*oem=04465-E2E01/)
})
