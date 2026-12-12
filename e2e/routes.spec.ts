import { type APIRequestContext, expect, test } from '@playwright/test'
import { GARAGE, PASSWORD, SUPPLIER, login, visit } from './support'

/**
 * Delivery routes (roadmap B11). The E2E API uses the demo stand-in for Google Maps
 * (MAPS_PROVIDER=fake): places from a table of area centres, nothing leaves the machine. The garage
 * orders a part for delivery (through the API, to keep the spec short), the supplier gives the job
 * to its driver, then the dispatcher and the driver see the suggested route. The order is cancelled
 * at the end so later specs see a normal state.
 */
test.describe.configure({ timeout: 150_000 })

const API = 'http://127.0.0.1:8011/api/v1'
const DRIVER = 'e2e-driver@saniyaparts.test'

async function session(request: APIRequestContext, email: string) {
  const res = await request.post(`${API}/auth/login`, { data: { login: email, password: PASSWORD }, headers: { Accept: 'application/json' } })
  expect(res.status()).toBe(200)
  const body = await res.json()
  const headers = { Accept: 'application/json', Authorization: `Bearer ${body.data.token}`, 'X-Company-Id': body.data.user.companies[0].id }
  return {
    companyId: body.data.user.companies[0].id as string,
    get: async (path: string) => (await (await request.get(`${API}${path}`, { headers })).json()).data,
    post: async (path: string, data: object = {}) => {
      const r = await request.post(`${API}${path}`, { headers, data })
      expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy()
      return (await r.json()).data
    },
  }
}

test('the dispatcher and the driver see a suggested route', async ({ page, request }) => {
  const garage = await session(request, GARAGE)
  const supplier = await session(request, SUPPLIER)
  const listing = (await garage.get('/marketplace/listings?q=E2E%20Front%20brake%20pads'))[0]
  await garage.post('/cart', { listing_id: listing.id, quantity: 1 })
  const order = await garage.post('/orders', {
    supplier_id: supplier.companyId, delivery_method: 'delivery', payment_method: 'cod',
    delivery_emirate: 'sharjah', delivery_area: 'industrial_area_1', delivery_address: 'Warehouse 9',
  })
  await supplier.post(`/supplier/orders/${order.id}/confirm`, { fit_confirmed: true })
  const driver = (await supplier.get('/supplier/orders/carriers')).drivers.find((d: { name: string }) => d.name === 'E2E Driver')
  await supplier.post(`/supplier/orders/${order.id}/delivery`, { driver_id: driver.id })

  try {
    // The dispatcher: the job under its area, and the driver's route.
    await login(page, SUPPLIER)
    await visit(page, '/delivery/routes')
    await expect(page.getByRole('heading', { name: 'Delivery routes', level: 1 })).toBeVisible()
    const areas = page.getByRole('region', { name: 'Open jobs by drop-off area' })
    await expect(areas.getByText('Industrial Area 1 · Sharjah')).toBeVisible()
    await expect(areas.getByRole('link', { name: order.number })).toBeVisible()
    const drivers = page.getByRole('region', { name: 'Drivers' })
    await expect(drivers.getByText('E2E Driver')).toBeVisible()
    await drivers.getByRole('button', { name: 'Suggest route' }).click()
    const stops = drivers.getByRole('list', { name: 'Stops in suggested order' })
    await expect(stops.getByTestId('stop-1')).toContainText('Pick up from E2E Auto Spares')
    await expect(stops.getByTestId('stop-2')).toContainText('Deliver to E2E Garage')
    await expect(stops.getByTestId('stop-2')).toContainText('Warehouse 9, Industrial Area 1, Sharjah')
    await expect(drivers.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=/)
    await page.screenshot({ path: 'test-results/routes-dispatcher.png', fullPage: true })

    // The driver: their own route, from the menu.
    await login(page, DRIVER)
    await visit(page, '/delivery')
    await page.getByRole('link', { name: 'My route' }).click()
    await expect(page.getByRole('heading', { name: 'My route', level: 1 })).toBeVisible()
    await expect(page.getByTestId('stop-1')).toContainText('Pick up from E2E Auto Spares')
    await expect(page.getByTestId('stop-2')).toContainText(order.number)
    await page.screenshot({ path: 'test-results/routes-driver.png', fullPage: true })
  } finally {
    await supplier.post(`/supplier/orders/${order.id}/cancel`, { reason: 'E2E route test finished' })
  }
})
