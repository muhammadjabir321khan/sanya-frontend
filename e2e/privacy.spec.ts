import { expect, test } from '@playwright/test'
import { GARAGE, login, visit } from './support'

test('the published terms and privacy policy are public', async ({ page }) => {
  await visit(page, '/legal/privacy')
  await expect(page.getByText(/Version 1\.0/).first()).toBeVisible()
  await page.getByRole('link', { name: 'Terms of Service' }).first().click()
  await expect(page).toHaveURL(/\/legal\/terms/)
})

test('a signed-in user can request a copy of their data', async ({ page }) => {
  await login(page, GARAGE)
  // The seeded user has accepted the current documents, so no consent prompt blocks the page.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await visit(page, '/settings/privacy')
  await expect(page.getByRole('heading', { name: 'Privacy & data', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Request a copy' }).click()
  await expect(page.getByText('We are preparing your data.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()
})
