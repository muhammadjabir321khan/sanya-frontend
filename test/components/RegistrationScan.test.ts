import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import RegistrationScan from '~/components/RegistrationScan.vue'

describe('RegistrationScan', () => {
  it('needs the front photo before it can read the card', async () => {
    const w = await mountSuspended(RegistrationScan)
    const read = w.findAll('button').find((b) => b.text() === 'Read card')!
    expect(read.attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('deleted within 24 hours')
  })

  it('lets the user fall back to manual entry', async () => {
    const w = await mountSuspended(RegistrationScan)
    await w.findAll('button').find((b) => b.text() === 'Enter by hand')!.trigger('click')
    expect(w.emitted('cancel')).toHaveLength(1)
  })
})
