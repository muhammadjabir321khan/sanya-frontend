import { expect, test, type Page } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

/**
 * The core marketplace loop: garage requests a quote, supplier quotes, garage accepts and orders,
 * supplier receives the order. Each step builds on the previous one.
 */
test.describe.configure({ mode: 'serial' })

const PART = 'Front brake pads'
const SUPPLIER_NAME = 'E2E Auto Spares'
const GARAGE_NAME = 'E2E Garage'

let rfqPath = ''
let rfqReference = ''
let orderId = ''
let orderTotal = ''

/** Accept the next window.confirm() the page shows. */
function confirmNextDialog(page: Page) {
  page.once('dialog', (dialog) => dialog.accept())
}

test.describe('RFQ to order', () => {
  test('garage creates and sends an RFQ', async ({ page }) => {
    await login(page, GARAGE)
    await visit(page, '/garage/rfqs/new')
    await expect(page.getByRole('heading', { level: 1, name: 'New request for quotation' })).toBeVisible()

    const vehicle = page.getByLabel('From your garage')
    const camry = vehicle.getByRole('option', { name: /^E2E Camry · / })
    await vehicle.selectOption(await camry.getAttribute('value') ?? '')

    await page.getByLabel('Part name').fill(PART)
    await page.getByLabel('Category', { exact: true }).selectOption({ label: 'Brake pads & shoes' })
    await expect(page.getByLabel('Delivery area')).not.toHaveValue('')

    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page).toHaveURL(/\/garage\/rfqs\/(?!new$)[^/]+$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Draft request' })).toBeVisible()
    rfqPath = new URL(page.url()).pathname

    await page.getByRole('button', { name: 'Send request' }).click()

    // Matching runs synchronously in the e2e env, so the request is open for quotes straight away.
    await expect(page.getByText('Awaiting quotations', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /Quotations/ })).toBeVisible()
    await expect(page.getByText(`1 × ${PART}`)).toBeVisible()
    const asked = page.getByRole('main').locator('section').filter({ has: page.getByRole('heading', { name: 'Suppliers asked' }) })
    await expect(asked).toContainText(SUPPLIER_NAME)

    // The reference (e.g. RFQ-…) sits just above the title.
    rfqReference = (await page.getByRole('heading', { level: 1 }).locator('xpath=preceding-sibling::p[1]').textContent())?.trim() ?? ''
    expect(rfqReference).not.toBe('')
  })

  test('supplier finds the RFQ and sends a quotation', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, '/supplier/rfqs')

    const row = page.getByRole('link').filter({ hasText: rfqReference })
    await expect(row).toBeVisible()
    await row.click()
    await expect(page).toHaveURL(/\/supplier\/rfqs\/[^/]+$/)
    await hydrated(page)
    await expect(page.getByText(rfqReference)).toBeVisible()
    await expect(page.getByText(`1 × ${PART}`)).toBeVisible()

    await expect(page.getByLabel('Part offered')).toHaveValue(PART)
    await page.getByLabel('Condition').selectOption({ label: 'New – aftermarket' })
    await page.getByLabel('Unit price (AED)').fill('175')
    await expect(page.getByText('AED 175.00')).toBeVisible() // running total

    confirmNextDialog(page)
    await page.getByRole('button', { name: 'Send quotation' }).click()

    await expect(page.getByText('Sent', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send revision' })).toBeVisible()
  })

  test('garage makes a lower offer and the supplier accepts it', async ({ page }) => {
    await login(page, GARAGE)
    await visit(page, rfqPath)
    const quote = page.getByRole('article').filter({ hasText: SUPPLIER_NAME })
    await quote.getByRole('button', { name: 'Make an offer' }).click()
    await quote.getByLabel(/Your total offer/).fill('160')
    await expect(quote.getByText('You ask for AED 15.00 less.')).toBeVisible()
    await quote.getByLabel('Note to the supplier').fill('We order every week')
    await quote.getByRole('button', { name: 'Send offer' }).click()
    await expect(quote.getByText('Waiting for the supplier to answer.')).toBeVisible()

    await login(page, SUPPLIER)
    await visit(page, rfqPath.replace('/garage/', '/supplier/'))
    await expect(page.getByText('The buyer offers AED 160.00 (you quoted AED 175.00)')).toBeVisible()
    await expect(page.getByText('“We order every week”')).toBeVisible()
    await page.screenshot({ path: 'test-results/negotiation-supplier.png', fullPage: true })
    await page.getByRole('button', { name: 'Accept AED 160.00' }).click()
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
    await expect(page.getByLabel('Unit price (AED)')).toHaveValue('160')
  })

  test('garage accepts the quotation and places the order', async ({ page }) => {
    await login(page, GARAGE)
    await visit(page, rfqPath)

    const quote = page.getByRole('article').filter({ hasText: SUPPLIER_NAME })
    await expect(quote).toBeVisible()
    await expect(quote).toContainText('AED 160.00') // the agreed price
    await expect(quote).toContainText('New – aftermarket')

    confirmNextDialog(page)
    await quote.getByRole('button', { name: 'Accept quotation' }).click()
    await expect(page.getByText('Accepted', { exact: true }).first()).toBeVisible()

    await quote.getByRole('link', { name: 'Place order' }).click()
    await expect(page).toHaveURL(/\/checkout\?quotation=/)
    await hydrated(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible()
    await expect(page.getByText(SUPPLIER_NAME)).toBeVisible()

    await page.getByRole('radio', { name: /Delivery/ }).check()
    await page.getByLabel('Address', { exact: true }).fill('Warehouse 12, Industrial Area 4, Sharjah')
    await page.getByRole('radio', { name: /Cash on delivery/ }).check()

    // Subtotal is the agreed price; the total adds whatever delivery fee the API charges.
    const summary = page.locator('dl')
    const row = (label: string) => summary.locator('div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')
    await expect(row('Subtotal')).toHaveText('AED 160.00')
    await expect(row('Total')).toHaveText(/^AED [\d,]+\.\d\d$/)
    orderTotal = (await row('Total').textContent())!.trim()

    await page.getByRole('button', { name: 'Place order' }).click()

    await expect(page).toHaveURL(/\/garage\/orders\/[^/]+$/)
    orderId = new URL(page.url()).pathname.split('/').pop()!

    await visit(page, '/garage/orders')
    const order = page.locator('tr', { has: page.locator(`a[href="/garage/orders/${orderId}"]`) })
    await expect(order).toBeVisible()
    await expect(order).toContainText(SUPPLIER_NAME)
    await expect(order).toContainText(orderTotal)
    await expect(order).toContainText('Waiting for supplier')

    // The RFQ now links to the order.
    await visit(page, rfqPath)
    await expect(page.getByRole('link', { name: 'View order' })).toHaveAttribute('href', `/garage/orders/${orderId}`)
  })

  test('supplier sees the new order', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, '/supplier/orders')
    await expect(page.getByRole('heading', { level: 1, name: 'Orders' })).toBeVisible()

    const order = page.locator('tr', { has: page.locator(`a[href="/supplier/orders/${orderId}"]`) })
    await expect(order).toBeVisible()
    await expect(order).toContainText(GARAGE_NAME)
    await expect(order).toContainText(orderTotal)
    await expect(order).toContainText('Waiting for supplier')
  })
})
