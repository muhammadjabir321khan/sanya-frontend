import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, hydrated, login, visit } from './support'

/**
 * Card payments through Stripe Connect, with the fake gateway (nothing reaches Stripe): the supplier
 * links a Stripe account, the garage pays by card at checkout (the card is held), and the supplier's
 * confirmation charges it.
 */
test.describe.configure({ timeout: 150_000 })

test('a supplier links Stripe; a garage pays by card; confirming charges the card', async ({ page, browser }) => {
  // The supplier links its Stripe account (the fake onboarding returns straight to the page).
  await login(page, SUPPLIER)
  await visit(page, '/supplier/payments')
  await expect(page.getByRole('heading', { name: 'Card payments', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Link a Stripe account' }).click()
  await expect(page).toHaveURL(/\/supplier\/payments$/)
  await expect(page.getByTestId('stripe-state')).toHaveText('Taking card payments')
  await expect(page.getByText('1.5% of the order plus 5% VAT')).toBeVisible()

  // The garage checks out by card and comes back from the (fake) Stripe page with the card held.
  const garage = await (await browser.newContext()).newPage()
  await login(garage, GARAGE)
  await visit(garage, '/products?q=E2E%20Front%20brake%20pads')
  await garage.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await hydrated(garage)
  await garage.getByRole('button', { name: 'Add to cart' }).click()
  await expect(garage.getByRole('link', { name: 'View cart' })).toBeVisible()
  await visit(garage, '/cart')
  await garage.getByRole('link', { name: 'Check out with this supplier' }).first().click()
  await expect(garage).toHaveURL(/\/checkout\?supplier=/)
  await hydrated(garage)
  await garage.getByRole('radio', { name: /^Pick up/ }).check()
  await garage.getByRole('radio', { name: /^Pay by card/ }).check()
  await garage.getByRole('button', { name: 'Place order' }).click()
  await expect(garage).toHaveURL(/\/garage\/orders\/[0-9a-f-]{36}$/)
  const orderId = new URL(garage.url()).pathname.split('/').pop()!
  await hydrated(garage)
  await expect(garage.getByTestId('card-payment')).toContainText('is held on your card')
  await garage.screenshot({ path: 'test-results/card-held.png', fullPage: true })

  // The supplier confirms, which charges the card.
  await visit(page, `/supplier/orders/${orderId}`)
  await expect(page.getByTestId('card-payment')).toContainText("is held on the buyer's card")
  await page.getByRole('button', { name: 'Confirm and charge the card' }).click()
  await expect(page.getByTestId('card-payment')).toContainText('Paid by card')
  await expect(page.getByTestId('card-payment')).toContainText('Platform card fee')

  await garage.reload()
  await hydrated(garage)
  await expect(garage.getByTestId('card-payment')).toContainText('Paid by card')
  await expect(garage.getByTestId('card-payment')).not.toContainText('Platform card fee')

  await visit(page, '/supplier/payments')
  await expect(page.locator('li').filter({ hasText: 'Paid' }).first()).toBeVisible()
})
