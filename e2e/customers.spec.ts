import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/** Garage customers directory (roadmap A7): add a customer, link their car, estimate for them, see the history. */
test('a garage adds a customer, links their car, writes an estimate for them and sees it in their history', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/garage/customers')
  await page.getByRole('button', { name: 'Add customer' }).first().click()
  await page.getByLabel('Name', { exact: true }).fill('E2E Omar Saeed')
  await page.getByLabel('Phone', { exact: true }).fill('+971 52 000 1111')
  await page.getByLabel('Notes', { exact: true }).fill('Prefers WhatsApp')
  await page.locator('form').getByRole('button', { name: 'Add customer' }).click()
  await expect(page).toHaveURL(/\/garage\/customers\/[^/]+$/)
  await expect(page.getByRole('heading', { name: 'E2E Omar Saeed' })).toBeVisible()

  const carSelect = page.getByLabel('Link one of your cars')
  await carSelect.selectOption((await carSelect.locator('option', { hasText: 'E2E Camry' }).getAttribute('value'))!)
  await page.getByRole('button', { name: 'Link', exact: true }).click()
  await expect(page.getByRole('button', { name: /Unlink 2018 Toyota/ })).toBeVisible()

  // "New estimate" opens the form with the customer and their only car filled in.
  await page.getByRole('link', { name: 'New estimate' }).click()
  await expect(page).toHaveURL(/\/garage\/estimates\/new\?customer=/)
  await expect(page.getByLabel('Customer name')).toHaveValue('E2E Omar Saeed')
  await expect(page.getByText('Customer: E2E Omar Saeed')).toBeVisible()
  await expect(page.getByLabel('Car', { exact: true })).toHaveValue(/^2018 Toyota/)
  await page.getByRole('button', { name: 'Add labour' }).click()
  await page.locator('tbody tr').last().getByLabel('Item').fill('Inspection')
  await page.locator('tbody tr').last().getByLabel('Unit price (before VAT)').fill('100')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page).toHaveURL(/\/garage\/estimates\/[^/]+$/)

  await page.getByRole('link', { name: /Customer history/ }).click()
  await expect(page.getByRole('heading', { name: 'E2E Omar Saeed' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Estimate.*Draft.*2018 Toyota/ })).toBeVisible()

  // Typing a known name suggests the customer.
  await visit(page, '/garage/estimates/new')
  await page.getByLabel('Customer name').fill('E2E Om')
  await page.getByRole('button', { name: /E2E Omar Saeed/ }).click()
  await expect(page.getByLabel('Customer name')).toHaveValue('E2E Omar Saeed')
  await expect(page.getByLabel(/Customer mobile/)).toHaveValue('+971 52 000 1111')

  // The directory lists them and finds them by phone number.
  await visit(page, '/garage/customers')
  await page.getByRole('searchbox').fill('0520001111')
  await expect(page.getByRole('row', { name: /E2E Omar Saeed/ })).toBeVisible()
  await page.screenshot({ path: 'test-results/customers-list.png', fullPage: true })
})
