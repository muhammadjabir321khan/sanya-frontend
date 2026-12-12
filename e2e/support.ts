import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'E2e-password-1'
export const GARAGE = 'e2e-garage@saniyaparts.test'
export const SUPPLIER = 'e2e-supplier@saniyaparts.test'

/**
 * Wait until Vue has hydrated the server-rendered page. Before that, clicks on form buttons
 * trigger a native (non-JS) form submit and the page's handlers never run.
 */
export async function hydrated(page: Page) {
  await page.waitForFunction(() => !!(document.querySelector('#__nuxt') as { __vue_app__?: unknown } | null)?.__vue_app__)
}

/** Navigate and wait for hydration. */
export async function visit(page: Page, url: string) {
  await page.goto(url)
  await hydrated(page)
}

export async function login(page: Page, email: string) {
  await page.context().clearCookies()
  await visit(page, '/login')
  await page.locator('#login').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page).not.toHaveURL(/\/login/)
}
