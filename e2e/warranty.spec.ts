import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

/** Warranty wallet (roadmap A4): a delivered part appears with its end date and can be claimed in one tap. */
test.describe.serial('warranty wallet', () => {
  let orderId = ''
  let code = ''

  test('garage buys a part with a warranty', async ({ page }) => {
    await login(page, GARAGE)
    await visit(page, '/products?q=E2E')
    await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
    await hydrated(page)
    await page.getByRole('button', { name: 'Add to cart' }).click()
    await expect(page.getByRole('link', { name: 'View cart' })).toBeVisible()
    await visit(page, '/cart')
    await page.getByRole('link', { name: 'Check out with this supplier' }).first().click()
    await hydrated(page)
    await page.getByRole('radio', { name: /Pick up/ }).check()
    await page.getByRole('button', { name: 'Place order' }).click()
    await expect(page).toHaveURL(/\/garage\/orders\/[^/]+$/)
    orderId = new URL(page.url()).pathname.split('/').pop()!
  })

  test('supplier confirms, prepares and hands it over', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, `/supplier/orders/${orderId}`)
    await page.getByRole('button', { name: 'Confirm order' }).click()
    await page.getByRole('button', { name: 'Ready for collection' }).click()
    await expect(page.getByLabel("Buyer's code")).toBeVisible()

    await login(page, GARAGE)
    await visit(page, `/garage/orders/${orderId}`)
    code = (await page.locator('p.font-mono.text-4xl').textContent())!.trim()
    expect(code).toMatch(/^\d{6}$/)

    await login(page, SUPPLIER)
    await visit(page, `/supplier/orders/${orderId}`)
    await page.getByLabel("Buyer's code").fill(code)
    await page.getByLabel('Cash collected (AED)').fill('180')
    await page.getByRole('button', { name: 'Hand over', exact: true }).click()
    await expect(page.getByLabel("Buyer's code")).toBeHidden() // the handover form is gone once delivered
  })

  test('the part is in the warranty wallet and a claim opens prefilled', async ({ page }) => {
    await login(page, GARAGE)
    await visit(page, '/garage/warranties')
    const row = page.locator('tr', { hasText: 'E2E Front brake pads' }).first()
    await expect(row).toBeVisible()
    await expect(row).toContainText('180 days left')
    await page.screenshot({ path: 'test-results/warranty-wallet.png', fullPage: true })

    await row.getByRole('link', { name: 'Claim warranty' }).click()
    await expect(page).toHaveURL(/\/garage\/cases\/new\?.*reason=warranty/)
    await hydrated(page)
    await expect(page.getByRole('radio', { name: /Warranty/ })).toBeChecked()
    await page.screenshot({ path: 'test-results/warranty-claim.png', fullPage: true })
  })
})
