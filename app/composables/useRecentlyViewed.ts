import type { MarketListing } from '~/types/api'

const KEY = 'sp_recently_viewed'
const MAX = 8

/**
 * Products this browser opened recently, kept only in localStorage (nothing is sent to the
 * server). Read it on the client: the list is empty during server rendering.
 */
export function useRecentlyViewed() {
  const items = useState<MarketListing[]>('recently-viewed', () => [])

  function load() {
    if (!import.meta.client) return
    try {
      items.value = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    } catch {
      items.value = []
    }
  }

  function remember(l: MarketListing) {
    if (!import.meta.client) return
    load()
    // Keep only what a card needs, not the full detail payload. Offers end, so store the regular
    // price only: a stored card never shows an offer that may be over.
    const regular = l.list_price ?? l.price
    const card: MarketListing = {
      id: l.id, title: l.title, oem_number: l.oem_number, condition: l.condition, price: regular, list_price: regular, on_sale: false, sale_ends_at: null, tiers: [],
      stock_state: l.stock_state,
      warranty_days: l.warranty_days, return_days: l.return_days, thumb_url: l.thumb_url, brand: l.brand, category: l.category, supplier: l.supplier,
    }
    items.value = [card, ...items.value.filter((x) => x.id !== l.id)].slice(0, MAX)
    try {
      localStorage.setItem(KEY, JSON.stringify(items.value))
    } catch { /* storage full or blocked: the list is a convenience only */ }
  }

  function clear() {
    items.value = []
    if (import.meta.client) localStorage.removeItem(KEY)
  }

  return { items, load, remember, clear }
}
