import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { SUPPLIER, login, visit } from './support'

/**
 * Accounting (roadmap B10). The E2E API uses the demo stand-in for Zoho Books (ACCOUNTING_ZOHO=fake):
 * the sign-in comes straight back to the page and documents get made-up ids, so nothing leaves the
 * machine. The supplier owner connects, saves the settings, sends, reads the log, downloads a Tally
 * file and disconnects again so later specs see a normal state.
 */
test.describe.configure({ timeout: 120_000 })

test('an owner connects Zoho Books, sends, and downloads a Tally file', async ({ page }) => {
  await login(page, SUPPLIER)
  await visit(page, '/settings/accounting')
  await expect(page.getByRole('heading', { name: 'Accounting', level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')

  const zoho = page.getByRole('region', { name: 'Zoho Books' })
  await zoho.getByRole('button', { name: 'Connect Zoho Books' }).click()
  // Back from the (demo) sign-in: the only organisation is chosen and the settings open.
  await expect(page.getByText('Zoho Books is connected.')).toBeVisible()
  await expect(page).toHaveURL(/\/settings\/accounting$/)
  await expect(zoho.getByText('Demo books (nothing is sent)')).toBeVisible()
  await expect(zoho.getByLabel('VAT tax in Zoho')).toHaveValue('demo-vat')
  await zoho.getByLabel('Send documents from').fill('2020-01-01')
  await zoho.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await expect(zoho.getByText(/Documents from/)).toBeVisible()

  await zoho.getByRole('button', { name: 'Send now' }).click()
  await expect(page.getByText(/^Sending now\./)).toBeVisible()
  const counts = zoho.getByTestId('sync-counts')
  await expect(counts).toBeVisible()
  await expect(zoho.getByText('Last sent').locator('..')).not.toContainText('never')
  await zoho.getByRole('button', { name: 'What was sent' }).click()
  await expect(zoho.getByRole('table', { name: 'Documents sent to Zoho Books' })).toBeVisible()
  await page.screenshot({ path: 'test-results/accounting.png', fullPage: true })

  // A Tally file for this year's sales.
  const files = page.getByRole('region', { name: 'Download for Tally, QuickBooks or Excel' })
  await files.getByLabel('From').fill(`${new Date().getFullYear()}-01-01`)
  const downloading = page.waitForEvent('download')
  await files.getByRole('button', { name: 'Download' }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toMatch(/^saniyaparts-sales-\d{4}-01-01-to-\d{4}-\d{2}-\d{2}\.xml$/)
  const xml = readFileSync((await file.path())!, 'utf-8')
  expect(xml).toContain('<TALLYREQUEST>Import Data</TALLYREQUEST>')

  // Clean up.
  page.on('dialog', d => d.accept())
  await zoho.getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByText('Zoho Books is disconnected.')).toBeVisible()
  await expect(zoho.getByRole('button', { name: 'Connect Zoho Books' })).toBeVisible()
})
