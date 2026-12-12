import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, login, visit } from './support'

test.describe.configure({ timeout: 120_000 }) // three logins on the single-threaded test server

test('a garage asks a supplier about a part and the supplier replies', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/products?q=E2E')
  await page.getByRole('link', { name: /E2E Front brake pads/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Front brake pads' })).toBeVisible()

  await page.getByRole('button', { name: 'Message the supplier' }).click()
  await expect(page).toHaveURL(/\/garage\/messages\/new/)
  await expect(page.getByRole('heading', { name: 'New message' })).toBeVisible()
  await page.getByPlaceholder('Write a message…').fill('Do these fit a 2019 Camry?')
  await page.getByRole('button', { name: 'Send', exact: true }).click()

  await expect(page).toHaveURL(/\/garage\/messages\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Do these fit a 2019 Camry?')).toBeVisible()
  await page.screenshot({ path: 'test-results/messages-garage.png', fullPage: true })

  // The supplier sees one unread thread and answers it.
  await login(page, SUPPLIER)
  await visit(page, '/supplier/messages')
  const thread = page.getByRole('link', { name: /Do these fit a 2019 Camry\?/ })
  await expect(thread).toBeVisible()
  await expect(thread.getByLabel('1 unread')).toBeVisible()
  await page.screenshot({ path: 'test-results/messages-supplier-list.png', fullPage: true })
  await thread.click()
  await page.getByPlaceholder('Write a message…').fill('Yes, they fit 2018 to 2023.')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('Yes, they fit 2018 to 2023.')).toBeVisible()

  // Back at the garage, the reply is there and the button reopens the same thread.
  await login(page, GARAGE)
  await visit(page, '/garage/messages')
  await expect(page.getByRole('link', { name: /Yes, they fit 2018 to 2023\./ })).toBeVisible()
  await page.getByRole('link', { name: /Yes, they fit 2018 to 2023\./ }).click()
  await expect(page.getByText('Do these fit a 2019 Camry?')).toBeVisible()
  await expect(page.getByText('Yes, they fit 2018 to 2023.')).toBeVisible()
  // Reading it clears the unread count in the sidebar.
  await expect(page.getByRole('link', { name: 'Messages', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Messages\s*\d/ })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/messages-thread.png', fullPage: true })
})
