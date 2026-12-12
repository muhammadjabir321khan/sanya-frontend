import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

test('a garage sends a repair estimate, the owner approves it, and the garage orders the parts', async ({ page, browser }) => {
  await login(page, GARAGE)
  await visit(page, '/garage/estimates/new')

  await page.getByLabel('Customer name').fill('Ahmed Al Mansoori')
  await page.getByLabel('Car', { exact: true }).fill('Toyota Camry 2019')
  await page.getByRole('searchbox', { name: /Search marketplace parts/ }).fill('E2E Front')
  await page.getByRole('button', { name: /E2E Front brake pads/ }).first().click()
  await page.getByRole('button', { name: 'Add labour' }).click()
  await page.locator('tbody tr').last().getByLabel('Item').fill('Replace front pads')
  await page.locator('tbody tr').last().getByLabel('Unit price (before VAT)').fill('150')

  await page.getByRole('button', { name: "Save and get the owner's link" }).click()
  await expect(page.getByText('Send this link to the owner')).toBeVisible()
  const link = (await page.locator('code').first().innerText()).trim()
  expect(link).toContain('/estimate/')

  // The car owner: no account, only the link.
  const owner = await (await browser.newContext()).newPage()
  await owner.goto(link)
  await expect(owner.getByText('Prepared for Ahmed Al Mansoori')).toBeVisible()
  await expect(owner.getByText(/your cost/)).toHaveCount(0)
  await owner.getByLabel('Type your name to approve').fill('Ahmed')
  await owner.getByRole('button', { name: /^Approve/ }).click()
  await expect(owner.getByText(/Approved by Ahmed/)).toBeVisible()

  await page.reload()
  await expect(page.getByText('Approved by Ahmed')).toBeVisible()
  await page.getByRole('button', { name: 'Order approved parts' }).click()
  await expect(page.getByText(/part(s)? added to your cart/)).toBeVisible()
  await page.screenshot({ path: 'test-results/estimate-approved.png', fullPage: true })
})
