import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/**
 * The purchasing assistant (roadmap B8). The E2E API answers with the demo agent
 * (ASSISTANT_AGENT=fake): a fixed recipe over the real tools, no model called. A garage asks for
 * the cheapest pads, adds the proposed cart, then has a request for quotes drafted. Nothing is
 * ordered or sent; the spec removes the cart line and the draft so later specs see a normal state.
 */
test.describe.configure({ timeout: 150_000 }) // several calls on the single-threaded test server

test('the assistant proposes a cart and a draft request, and only the buttons act on them', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/assistant')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: 'Purchasing assistant' })).toBeVisible()

  // A suggestion asks for the cheapest pads in stock.
  await page.getByRole('button', { name: 'Front brake pads, cheapest in stock' }).click()
  await expect(page.getByText(/The cheapest in stock is E2E Front brake pads from E2E Auto Spares/)).toBeVisible()
  await expect(page).toHaveURL(/\/assistant\?chat=[0-9a-f-]{36}$/)
  await expect(page.getByRole('group', { name: 'Offers for front brake pads' }).getByRole('link', { name: /E2E Front brake pads/ })).toBeVisible()

  const cart = page.getByRole('group', { name: 'Proposed cart' })
  await expect(cart).toContainText('1 × E2E Front brake pads')
  await expect(cart).toContainText('AED 180.00')
  await page.screenshot({ path: 'test-results/assistant-cart.png', fullPage: true })
  await cart.getByRole('button', { name: 'Add to cart' }).click()
  await expect(cart.getByText('Added to your cart.')).toBeVisible()
  await expect(cart.getByRole('button', { name: 'Add to cart' })).toHaveCount(0)

  // Same chat: a request for quotes, drafted only when the button is pressed.
  await page.getByLabel('e.g. Rear brake discs').fill('send a request for quotes for 2 pcs radiator')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const rfq = page.getByRole('group', { name: 'Proposed request for quotes' })
  await expect(rfq).toContainText('2 × Radiator')
  await rfq.getByRole('button', { name: 'Create draft request' }).click()
  await expect(rfq.getByText('Draft request saved.')).toBeVisible()

  // The chat is kept and opens again with its cards' state.
  await page.reload()
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('group', { name: 'Proposed cart' }).getByText('Added to your cart.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Front brake pads, cheapest in stock' })).toBeVisible()

  // The draft was not sent: delete it. Then empty the cart line.
  await page.getByRole('group', { name: 'Proposed request for quotes' }).getByRole('link', { name: 'Open the draft' }).click()
  await page.waitForURL(/\/garage\/rfqs\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Draft request' })).toBeVisible()
  await expect(page.getByText('2 × Radiator')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/garage\/rfqs$/)

  await visit(page, '/cart')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText('E2E Front brake pads').first()).toBeVisible()
  await page.getByRole('button', { name: 'Remove' }).first().click()
  await expect(page.getByText('E2E Front brake pads')).toHaveCount(0)
})
