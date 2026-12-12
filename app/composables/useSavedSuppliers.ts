import type { SavedSupplier } from '~/types/api'

/**
 * The active company's saved suppliers, loaded once and shared by every "Save" button.
 * Only buyers can save; for everyone else the list stays empty and buttons send to login.
 */
export function useSavedSuppliers() {
  const auth = useAuthStore()
  const api = useApi()
  const items = useState<SavedSupplier[] | null>('saved-suppliers', () => null)
  const canSave = computed(() => auth.isLoggedIn && !!auth.company?.capabilities?.can_buy && auth.can('orders.view'))

  async function load(force = false) {
    if (!canSave.value) return (items.value = [])
    if (items.value && !force) return items.value
    items.value = (await api<SavedSupplier[]>('/saved/suppliers').catch(() => ({ data: [] as SavedSupplier[] }))).data
    return items.value
  }
  const isSaved = (slug: string) => !!items.value?.some((s) => s.slug === slug)

  async function toggle(slug: string) {
    if (isSaved(slug)) await api(`/saved/suppliers/${slug}`, { method: 'DELETE' })
    else await api('/saved/suppliers', { method: 'POST', body: { slug } })
    await load(true)
  }

  // Preferred suppliers always receive the company's requests, or only they do (roadmap A12).
  const preferredCount = computed(() => items.value?.filter((s) => s.preferred).length ?? 0)
  async function setPreferred(slug: string, preferred: boolean) {
    await api(`/saved/suppliers/${slug}`, { method: 'PATCH', body: { preferred } })
    await load(true)
  }

  return { items, canSave, load, isSaved, toggle, preferredCount, setPreferred }
}
