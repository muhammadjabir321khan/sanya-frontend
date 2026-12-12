import { expect, type Page, test } from '@playwright/test'
import { PASSWORD, SUPPLIER, hydrated, login, visit } from './support'

/**
 * Sponsored listings (roadmap A13). The E2E seed offers sponsored places on Brakes. The supplier
 * books a week for its brake pads and gets an invoice; the platform's finance user records the
 * payment in the admin panel; buyers then see the listing, labelled Sponsored, above matching
 * search results. The booking is cancelled at the end so later specs see plain search results.
 */
test.describe.configure({ timeout: 150_000 })

const ADMIN = 'http://127.0.0.1:8011'
const FINANCE = 'e2e-finance@saniyaparts.test'

async function adminLogin(page: Page) {
  await page.goto(`${ADMIN}/login`)
  await page.locator('#email').fill(FINANCE)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/admin/)
}

test('a supplier books a sponsored week; it shows in search once paid', async ({ page, browser }) => {
  page.on('dialog', (d) => d.accept())

  // Book.
  await login(page, SUPPLIER)
  await visit(page, '/supplier/sponsored')
  await expect(page.getByRole('heading', { name: 'Sponsored listings', level: 1 })).toBeVisible()
  const listing = page.getByTestId('sponsor-listing')
  await expect(listing.locator('option', { hasText: 'E2E Front brake pads' })).toHaveCount(1)
  await listing.selectOption({ label: await listing.locator('option', { hasText: 'E2E Front brake pads' }).innerText() })
  const quote = page.getByTestId('sponsor-quote')
  await expect(quote).toContainText('1 × ')
  await expect(quote).toContainText('150')
  await page.getByRole('button', { name: 'Book and get the invoice' }).click()
  await expect(page.getByText(/Booked\. Invoice SUB-/)).toBeVisible()
  const row = page.locator('tr', { hasText: 'E2E Front brake pads' })
  await expect(row).toContainText('Awaiting payment')
  const number = (await row.locator('button.font-mono').innerText()).trim()
  expect(number).toMatch(/^SUB-/)

  // Not shown before payment.
  await visit(page, '/products?q=E2E%20Front%20brake%20pads')
  await expect(page.getByText('E2E Front brake pads').first()).toBeVisible()
  await expect(page.getByTestId('sponsored-results')).toHaveCount(0)

  // The platform records the payment in the admin panel.
  const staff = await browser.newContext()
  const admin = await staff.newPage()
  await adminLogin(admin)
  await admin.goto(`${ADMIN}/admin/billing/invoices?status=open`)
  const invoice = admin.locator('tr', { hasText: number })
  await expect(invoice).toContainText('sponsored')
  await invoice.getByRole('button', { name: 'Record payment' }).click()
  await invoice.locator('form').getByRole('button', { name: 'Record payment' }).click()
  await expect(admin.getByText(`Invoice ${number} marked as paid.`)).toBeVisible()
  await admin.goto(`${ADMIN}/admin/billing/sponsored`)
  await expect(admin.locator('tr', { hasText: 'E2E Front brake pads' })).toContainText('running')

  // Buyers see it above matching results, labelled; a click opens the listing.
  await visit(page, '/products?q=brake')
  const sponsored = page.getByTestId('sponsored-results')
  await expect(sponsored).toBeVisible()
  await expect(sponsored.getByText('Sponsored', { exact: true })).toBeVisible()
  await sponsored.getByRole('link', { name: /E2E Front brake pads/ }).click()
  await expect(page).toHaveURL(/\/products\/[0-9a-f-]{36}/)
  await hydrated(page)

  await visit(page, '/supplier/sponsored')
  await expect(page.locator('tr', { hasText: 'E2E Front brake pads' })).toContainText('Showing now')

  // Clean up: the platform cancels the booking.
  await admin.reload()
  const booking = admin.locator('tr', { hasText: 'E2E Front brake pads' })
  await booking.getByRole('button', { name: 'Cancel', exact: true }).click()
  await booking.getByPlaceholder('Reason').fill('E2E clean-up')
  await booking.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(admin.getByText('Booking cancelled.')).toBeVisible()
  await staff.close()

  await visit(page, '/products?q=brake')
  await expect(page.getByText('E2E Front brake pads').first()).toBeVisible()
  await expect(page.getByTestId('sponsored-results')).toHaveCount(0)
})
