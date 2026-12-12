import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import StarRating from '~/components/StarRating.vue'

describe('StarRating', () => {
  it('displays a rounded read-only rating', async () => {
    const w = await mountSuspended(StarRating, { props: { value: 3.6 } })
    expect(w.attributes('aria-label')).toBe('3.6 / 5')
    expect(w.findAll('.text-warning-dot')).toHaveLength(4)
  })

  it('emits the chosen value when editable', async () => {
    const w = await mountSuspended(StarRating, { props: { editable: true, modelValue: null, label: 'Quality' } })
    await w.findAll('input[type="radio"]')[3]!.setValue()
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([4])
  })
})
