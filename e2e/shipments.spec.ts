import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

/**
 * Multiple shipments (roadmap B3): the supplier hands one brake pad set over now; the buyer
 * collects it with the shipment's own code and sees what is still to come.
 */
test.describe.configure({ timeout: 150_000 }) // long flow on the single-threaded test server

test('a supplier sends part of an order ahead; the buyer collects it with its own code', async ({ page, browser }) => {
  // The garage orders at least two sets for pickup.
  await login(page, GARAGE)
  await visit(page, '/products?q=E2E')
  await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(page)
  await page.getByRole('button', { name: 'Add to cart' }).click()
  await expect(page.getByRole('link', { name: 'View cart' })).toBeVisible()
  await visit(page, '/cart')
  const line = page.locator('li, tr, article').filter({ has: page.getByRole('button', { name: '+ E2E Front brake pads' }) }).first()
  if ((await line.locator('span.tabular-nums').first().innerText()).trim() === '1') {
    await page.getByRole('button', { name: '+ E2E Front brake pads' }).click()
    await expect(line.locator('span.tabular-nums').first()).toHaveText('2')
  }
  await page.getByRole('link', { name: 'Check out with this supplier' }).first().click()
  await expect(page).toHaveURL(/\/checkout\?supplier=/)
  await hydrated(page)
  await page.getByRole('radio', { name: /Pick up/ }).check()
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page).toHaveURL(/\/garage\/orders\/[^/]+$/)
  const orderId = new URL(page.url()).pathname.split('/').pop()!

  // The supplier confirms and sends one set now.
  const supplier = await (await browser.newContext()).newPage()
  await login(supplier, SUPPLIER)
  await visit(supplier, `/supplier/orders/${orderId}`)
  await supplier.getByRole('button', { name: 'Confirm order' }).click()
  await supplier.getByRole('button', { name: 'Send part now' }).click()
  await supplier.getByLabel('Quantity to send now: E2E Front brake pads').fill('1')
  await supplier.getByLabel('Note for the buyer').fill('The rest arrives on Thursday')
  await supplier.getByRole('button', { name: 'Create shipment' }).click()
  const shipment = supplier.locator('article').filter({ hasText: 'Shipment 1' })
  await expect(shipment).toContainText('Ready to collect')
  await expect(shipment).toContainText('1 × E2E Front brake pads')

  // The buyer sees the shipment's code and what is still to come.
  await page.reload()
  const mine = page.locator('article').filter({ hasText: 'Shipment 1' })
  await expect(mine).toContainText('Ready to collect')
  await expect(mine).toContainText('The rest arrives on Thursday')
  const code = (await mine.locator('span.font-mono').innerText()).trim()
  expect(code).toMatch(/^\d{6}$/)
  await expect(page.getByRole('heading', { name: 'Still to come' })).toBeVisible()
  await page.screenshot({ path: 'test-results/shipment-buyer.png', fullPage: true })

  // At the counter: the supplier hands it over against that code.
  await supplier.getByLabel("Buyer's code for shipment 1").fill(code)
  await supplier.getByRole('button', { name: 'Hand over shipment' }).click()
  await expect(shipment).toContainText('Delivered')
  await expect(supplier.getByRole('heading', { name: 'Rest of the order' })).toBeVisible()
  await supplier.screenshot({ path: 'test-results/shipment-supplier.png', fullPage: true })
  await supplier.close()

  await page.reload()
  await expect(page.locator('article').filter({ hasText: 'Shipment 1' })).toContainText('Delivered')
})
