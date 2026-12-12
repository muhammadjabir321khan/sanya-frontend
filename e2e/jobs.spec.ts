import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/**
 * Workshop job cards (roadmap B2): an approved estimate becomes a job card; the garage assigns a
 * mechanic and a bay, logs time, records the parts fitted, and prints the card.
 */
test.describe.configure({ timeout: 150_000 }) // long flow on the single-threaded test server

test('an approved estimate becomes a job card the workshop runs and prints', async ({ page, browser }) => {
  await login(page, GARAGE)

  // An estimate the car owner approves (the same steps as the estimates spec).
  await visit(page, '/garage/estimates/new')
  await page.getByLabel('Customer name').fill('Khalid Rashed')
  await page.getByLabel('Car', { exact: true }).fill('Nissan Patrol 2020')
  await page.getByRole('searchbox', { name: /Search marketplace parts/ }).fill('E2E Front')
  await page.getByRole('button', { name: /E2E Front brake pads/ }).first().click()
  await page.getByRole('button', { name: 'Add labour' }).click()
  await page.locator('tbody tr').last().getByLabel('Item').fill('Replace front pads')
  await page.locator('tbody tr').last().getByLabel('Unit price (before VAT)').fill('150')
  await page.getByRole('button', { name: "Save and get the owner's link" }).click()
  await expect(page.getByText('Send this link to the owner')).toBeVisible()
  const link = (await page.locator('code').first().innerText()).trim()
  const owner = await (await browser.newContext()).newPage()
  await owner.goto(link)
  await owner.getByLabel('Type your name to approve').fill('Khalid')
  await owner.getByRole('button', { name: /^Approve/ }).click()
  await expect(owner.getByText(/Approved by Khalid/)).toBeVisible()
  await owner.close()

  // Open the job card from the approved estimate.
  await page.reload()
  await page.getByRole('button', { name: 'Open job card' }).click()
  await expect(page).toHaveURL(/\/garage\/jobs\/[^/]+$/)
  const jobPath = new URL(page.url()).pathname
  await expect(page.getByRole('heading', { level: 1, name: /^Job card JOB-/ })).toBeVisible()
  await expect(page.getByText('Nissan Patrol 2020')).toBeVisible()

  // Mechanic, bay and status.
  await page.getByLabel('Mechanic').selectOption({ label: 'E2E Garage Buyer' })
  await page.getByLabel('Bay', { exact: true }).fill('Bay 3')
  await page.getByLabel('Status').selectOption({ label: 'Waiting for parts' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible()

  // Time: the timer, then time typed in.
  await page.getByRole('button', { name: 'Start timer' }).click()
  await expect(page.getByText(/Your timer is running since/)).toBeVisible()
  await page.getByRole('button', { name: 'Stop timer' }).click()
  await expect(page.getByRole('button', { name: 'Start timer' })).toBeVisible()
  await page.getByLabel('Minutes').fill('40')
  await page.getByLabel('What was done').fill('Fitted the pads')
  await page.getByRole('button', { name: 'Add time' }).click()
  await expect(page.getByText('Fitted the pads')).toBeVisible()

  // Parts fitted, an extra part, and the work ticked off.
  await page.getByLabel('Quantity used: E2E Front brake pads').fill('1')
  await page.getByLabel('Quantity used: E2E Front brake pads').press('Tab')
  await page.getByLabel('Part name').fill('Brake cleaner')
  await page.getByLabel('Quantity', { exact: true }).fill('1')
  await page.getByRole('button', { name: 'Add a part' }).click()
  await expect(page.getByText('added in the workshop')).toBeVisible()
  await page.getByLabel('Done: Replace front pads').check()
  await expect(page.getByLabel('Done: Replace front pads')).toBeChecked()
  await page.screenshot({ path: 'test-results/job-card.png', fullPage: true })

  // The jobs list (from the sidebar) shows it under "Waiting for parts".
  await page.getByRole('navigation').first().getByRole('link', { name: 'Workshop jobs', exact: true }).click()
  await expect(page).toHaveURL(/\/garage\/jobs$/)
  const row = page.getByRole('row').filter({ hasText: 'Nissan Patrol 2020' })
  await expect(row).toContainText('E2E Garage Buyer')
  await expect(row).toContainText('Bay 3')
  await expect(row).toContainText('Waiting for parts')
  await page.screenshot({ path: 'test-results/jobs-list.png', fullPage: true })

  // The printable card.
  await visit(page, `${jobPath}/print`)
  await expect(page.getByRole('heading', { level: 1, name: /^Job card JOB-/ })).toBeVisible()
  await expect(page.getByText('Brake cleaner')).toBeVisible()
  await expect(page.getByText('Checked by')).toBeVisible()
  await page.screenshot({ path: 'test-results/job-card-print.png', fullPage: true })
})
