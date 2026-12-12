import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, login, visit } from './support'

/**
 * Supplier invoices (roadmap B7). The E2E API reads every invoice with the demo reader
 * (INVOICE_READER=fake): three lines, no outside service. A supplier checks the lines and
 * receives the brake pads into their listing; a garage reads a PDF and throws it away.
 */
test.describe.configure({ timeout: 150_000 }) // uploads and saves on the single-threaded test server

// A real 1×1 PNG: the API re-encodes photos, so it must be a valid image.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')

test('a supplier checks an invoice that was read and receives a line into a listing', async ({ page }) => {
  await login(page, SUPPLIER)
  await visit(page, '/purchase-invoices')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: 'Supplier invoices' })).toBeVisible()

  await page.getByLabel('Choose photos or a PDF').setInputFiles([{ name: 'invoice-p1.png', mimeType: 'image/png', buffer: PNG }])
  await expect(page.getByText('invoice-p1.png')).toBeVisible()
  await page.getByRole('button', { name: 'Read invoice' }).click()

  await page.waitForURL(/\/purchase-invoices\/[0-9a-f-]{36}$/)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Demo Auto Spares LLC' })).toBeVisible()
  await expect(page.getByLabel('Invoice no.')).toHaveValue('INV-1042')
  await expect(page.getByRole('img', { name: 'Page 1' })).toBeVisible()

  const pads = page.getByTestId('line-0')
  await expect(pads.getByLabel('Description')).toHaveValue('Front brake pad set')
  await expect(pads.getByLabel('Part number')).toHaveValue('04465-E2E01')
  // The listing is chosen when it carries the part number (another spec may have linked it to the
  // catalogue part); otherwise the name match is offered. Either way it is in the list.
  const option = pads.getByLabel('Receive into').locator('option', { hasText: /^Listing: E2E Front brake pads/ })
  const label = (await option.textContent()) ?? ''
  const before = Number(/\((\d+) in stock\)/.exec(label)?.[1])
  expect(before).toBeGreaterThan(0)
  await pads.getByLabel('Receive into').selectOption((await option.getAttribute('value'))!)

  // The engine oil isn't stocked: remove it. The lines no longer add up to the subtotal.
  await page.getByRole('button', { name: 'Remove line 3' }).click()
  await expect(page.getByText(/The lines add up to AED 500\.00, but the invoice says AED 970\.00/)).toBeVisible()

  await page.getByRole('button', { name: 'Save and receive 1 line into stock' }).click()
  await expect(page.getByText(/^Saved by /)).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: 'Front brake pad set' })
  await expect(row).toContainText('Listing: E2E Front brake pads')
  await expect(page.getByRole('row').filter({ hasText: 'Oil filter' })).toContainText('History only')
  await page.screenshot({ path: 'test-results/purchase-invoice-saved.png', fullPage: true })

  // The listing received the 4 sets, and the invoice is in the purchase history.
  await visit(page, '/supplier/inventory')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('row').filter({ hasText: 'E2E Front brake pads' })).toContainText(String(before + 4))
  await visit(page, '/purchase-invoices')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('row').filter({ hasText: 'INV-1042' })).toContainText('Demo Auto Spares LLC')
})

test('a garage reads a PDF invoice and discards it', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/purchase-invoices')
  await page.waitForLoadState('networkidle')

  await page.getByLabel('Choose photos or a PDF').setInputFiles([{ name: 'invoice.pdf', mimeType: 'application/pdf', buffer: PDF }])
  await page.getByRole('button', { name: 'Read invoice' }).click()
  await page.waitForURL(/\/purchase-invoices\/[0-9a-f-]{36}$/)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeVisible()
  // A garage receives into its stock list; with nothing on it yet, every line is history only.
  await expect(page.getByRole('button', { name: 'Save to purchase history' })).toBeVisible()

  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Discard' }).click()
  await page.waitForURL(/\/purchase-invoices\?status=review$/)
  await expect(page.getByText('Nothing to check')).toBeVisible()
})
