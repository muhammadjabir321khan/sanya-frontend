import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

test('a garage saves a part to a list and puts the whole list in the cart', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/products?q=E2E')
  await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Front brake pads' })).toBeVisible()

  await page.getByRole('button', { name: 'Save to list' }).click()
  await page.getByLabel('List name').fill('Weekly service')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByText('Added to “Weekly service”.')).toBeVisible()

  await page.getByRole('link', { name: 'Open list' }).click()
  await expect(page.getByRole('heading', { name: 'Weekly service' })).toBeVisible()
  await page.getByRole('button', { name: '+ E2E Front brake pads' }).click()
  await expect(page.getByText('2 parts').or(page.getByText('1 part'))).toBeVisible()

  await page.getByRole('button', { name: 'Add all to cart' }).click()
  await expect(page.getByText(/part(s)? added to your cart/)).toBeVisible()
  await page.screenshot({ path: 'test-results/saved-list.png', fullPage: true })

  await visit(page, '/garage/saved')
  await expect(page.getByRole('link', { name: /Weekly service/ })).toBeVisible()
})
