import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

/**
 * "Snap a part" (roadmap A9). The E2E API uses a canned reader (WHATSAPP_ORDERS_READER=fake): no
 * photo leaves the machine. It always answers "front brake pads".
 */
test('a garage snaps a part and finds it on the marketplace', async ({ page }) => {
  // A tiny valid PNG (1×1 pixel) stands in for a photo.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

  await login(page, GARAGE)
  await visit(page, '/garage/snap')
  await expect(page.getByText(/photo and WhatsApp readings left today/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Identify the part' })).toBeDisabled()

  await page.getByLabel('Take or choose a photo').setInputFiles({ name: 'part.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible()
  await page.getByLabel('Anything to add (optional)').fill('front axle')
  await page.getByRole('button', { name: 'Identify the part' }).click()

  await expect(page.getByRole('heading', { name: 'Front brake pads' })).toBeVisible()
  await expect(page.getByText('Car mentioned: Toyota')).toBeVisible()
  await expect(page.getByRole('link', { name: /E2E Front brake pads/ }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Get quotes' })).toHaveAttribute('href', /name=Front\+brake\+pads|name=Front%20brake%20pads/)
  await page.screenshot({ path: 'test-results/snap-result.png', fullPage: true })
})
