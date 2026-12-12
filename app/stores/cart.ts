import { defineStore } from 'pinia'
import type { CartGroup } from '~/types/api'

/** The signed-in user's cart for the active company (one cart per user per business). */
export const useCartStore = defineStore('cart', () => {
  const api = useApi()
  const auth = useAuthStore()
  const groups = ref<CartGroup[]>([])
  const count = ref(0)
  const loaded = ref(false)

  const canUse = computed(() => auth.isLoggedIn && !!auth.company?.capabilities.can_buy && auth.can('orders.create'))

  function apply(res: { data: CartGroup[]; meta: Record<string, unknown> }) {
    groups.value = res.data
    count.value = Number(res.meta.count ?? 0)
    loaded.value = true
  }

  async function refresh() {
    if (!canUse.value) {
      groups.value = []
      count.value = 0
      return
    }
    apply(await api<CartGroup[]>('/cart'))
  }

  async function add(listingId: string, quantity = 1) {
    apply(await api<CartGroup[]>('/cart', { method: 'POST', body: { listing_id: listingId, quantity } }))
  }

  async function update(lineId: number, quantity: number) {
    apply(await api<CartGroup[]>(`/cart/${lineId}`, { method: 'PATCH', body: { quantity } }))
  }

  async function remove(lineId: number) {
    apply(await api<CartGroup[]>(`/cart/${lineId}`, { method: 'DELETE' }))
  }

  return { groups, count, loaded, canUse, refresh, add, update, remove }
})
