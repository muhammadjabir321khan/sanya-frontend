import { expect, test } from '@playwright/test'
import { GARAGE, hydrated, login, visit } from './support'

/**
 * Purchase approvals (roadmap B1): the seeded garage buyer has an AED 100 spending limit. A purchase
 * above it waits for the owner; approving places the order in the buyer's name, with the owner
 * recorded as approver. The supplier never sees the purchase before it is approved.
 */
const BUYER = 'e2e-buyer@saniyaparts.test'

test.describe.configure({ mode: 'serial', timeout: 150_000 }) // long flows on the single-threaded test server

let approvalPath = ''

test('a purchase above the buyer\'s limit is sent for approval', async ({ page }) => {
  await login(page, BUYER)
  await visit(page, '/products?q=E2E')
  await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(page)
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('link', { name: 'View cart' })).toBeVisible()

  await visit(page, '/cart')
  await page.getByRole('link', { name: 'Check out with this supplier' }).first().click()
  await expect(page).toHaveURL(/\/checkout\?supplier=/)
  await hydrated(page)
  await page.getByRole('radio', { name: /Pick up/ }).check()
  await expect(page.getByText(/above your spending limit of AED 100\.00/)).toBeVisible()
  await page.getByLabel('Note for the approver').fill('Brake job on the Camry tomorrow')
  await expect(page.getByRole('button', { name: 'Place order' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Send for approval' }).click()

  await expect(page).toHaveURL(/\/garage\/approvals\/[^/]+$/)
  approvalPath = new URL(page.url()).pathname
  await expect(page.getByText('Waiting for a manager to approve.')).toBeVisible()
  await expect(page.getByText('Brake job on the Camry tomorrow')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve and order' })).toHaveCount(0) // not for the requester
})

test('the owner approves it and the order is placed in the buyer\'s name', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/garage/approvals')
  const row = page.getByRole('row').filter({ hasText: 'E2E Garage Buyer' })
  await expect(row).toContainText('E2E Auto Spares')
  await expect(row).toContainText('Waiting for approval')
  await page.screenshot({ path: 'test-results/approvals-list.png', fullPage: true })

  await visit(page, approvalPath)
  await expect(page.getByText('E2E Garage Buyer wants to order from E2E Auto Spares')).toBeVisible()
  await expect(page.getByText(/above the AED 100\.00 spending limit/)).toBeVisible()
  await page.screenshot({ path: 'test-results/approval-detail.png', fullPage: true })
  await page.getByRole('button', { name: 'Approve and order' }).click()

  // Approving opens the new order, placed in the buyer's name with the owner as approver.
  await expect(page).toHaveURL(/\/garage\/orders\/[^/]+$/)
  const orderPath = new URL(page.url()).pathname
  await expect(page.getByText('approved by E2E Garage Owner', { exact: false })).toBeVisible()
  await expect(page.getByText('E2E Front brake pads').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/approval-order.png', fullPage: true })

  // The request itself records the decision and links to the order.
  await visit(page, approvalPath)
  await expect(page.getByText(/^Approved by E2E Garage Owner/)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Open order / })).toHaveAttribute('href', orderPath)
  await expect(page.getByRole('button', { name: 'Approve and order' })).toHaveCount(0)
})
