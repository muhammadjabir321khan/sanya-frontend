import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

const VIN = 'JTMHV05J604123456'

test.describe.serial('compatibility check by VIN', () => {
  let orderId = ''

  test('garage orders a part for a VIN', async ({ page }) => {
    await login(page, GARAGE)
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
    await page.getByLabel('VIN (chassis number)').fill(VIN.toLowerCase())
    await expect(page.getByText(/^Fit guarantee:/)).toBeVisible()
    await page.screenshot({ path: 'test-results/fit-checkout.png', fullPage: true })
    await page.getByRole('button', { name: 'Place order' }).click()

    await expect(page).toHaveURL(/\/garage\/orders\/[^/]+$/)
    orderId = new URL(page.url()).pathname.split('/').pop()!
    await expect(page.getByText(VIN)).toBeVisible()
    await expect(page.getByText('Waiting for the supplier to check the parts fit this VIN.')).toBeVisible()
  })

  test('supplier must confirm the fit before confirming', async ({ page }) => {
    await login(page, SUPPLIER)
    await visit(page, `/supplier/orders/${orderId}`)
    const confirm = page.getByRole('button', { name: 'Confirm order' })
    await expect(confirm).toBeDisabled()
    await expect(page.getByRole('button', { name: "Parts don't fit" })).toBeVisible()

    await page.getByLabel('I checked that these parts fit this VIN').check()
    await page.screenshot({ path: 'test-results/fit-supplier.png', fullPage: true })
    await confirm.click()
    await expect(page.getByText(/You confirmed these parts fit this VIN on/)).toBeVisible()
  })

  test('buyer sees the confirmed fit', async ({ page }) => {
    await login(page, GARAGE)
    await visit(page, `/garage/orders/${orderId}`)
    await expect(page.getByText(/The supplier confirmed these parts fit this VIN on/)).toBeVisible()
  })
})
