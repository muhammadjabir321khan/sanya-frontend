import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import MonthlyChart from '~/components/MonthlyChart.vue'

const series = [
  { month: '2026-10', value: 1200 },
  { month: '2026-11', value: 0 },
  { month: '2026-12', value: 3400 },
]

describe('MonthlyChart', () => {
  it('draws one column per month and labels only the peak', async () => {
    const w = await mountSuspended(MonthlyChart, { props: { title: 'Revenue', series } })
    const items = w.findAll('[role="listitem"]')
    expect(items).toHaveLength(3)
    // Axis top rounds up to a clean 5,000; only the highest month (3,400) carries a label.
    expect(w.text()).toContain('5,000')
    expect(w.findAll('span.absolute.font-medium').map((s) => s.text())).toEqual(['3,400'])
    expect(items[1]!.attributes('aria-label')).toMatch(/: 0$/)
  })

  it('shows the value on focus and offers a table view', async () => {
    const w = await mountSuspended(MonthlyChart, { props: { title: 'Orders', series, format: (n: number) => `AED ${n}` } })
    await w.findAll('[role="listitem"]')[0]!.trigger('focus')
    expect(w.text()).toContain('AED 1200')
    const rows = w.findAll('details tr')
    expect(rows).toHaveLength(3)
    expect(rows[2]!.text()).toContain('AED 3400')
  })
})
