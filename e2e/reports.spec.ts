import { expect, test } from '@playwright/test'
import { GARAGE, SUPPLIER, login, visit } from './support'

test('garage sees purchase reports with charts and a CSV download', async ({ page }) => {
  await login(page, GARAGE)
  await visit(page, '/garage/reports')
  await expect(page.getByRole('heading', { name: 'Purchase reports' })).toBeVisible()
  await expect(page.getByText('Monthly spending (AED)')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Supplier performance' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download CSV' })).toBeVisible()
})

test('a supplier on the starter plan is offered an upgrade instead of reports', async ({ page }) => {
  await login(page, SUPPLIER)
  await visit(page, '/supplier/reports')
  await expect(page.getByText('Reports are part of the Growth plan and above')).toBeVisible()
  await expect(page.getByRole('link', { name: 'See plans' })).toBeVisible()
})
