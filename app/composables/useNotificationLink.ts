import type { AppNotification } from '~/types/api'

/** Opening a notification: mark it read, switch to its company if needed, follow its link. */
export function useNotificationLink() {
  const api = useApi()
  const auth = useAuthStore()

  return async (n: AppNotification, onRead?: () => void) => {
    if (!n.read_at) {
      n.read_at = new Date().toISOString()
      onRead?.()
      api(`/notifications/${n.id}/read`, { method: 'POST', company: false }).catch(() => {})
    }
    if (n.company_id && n.company_id !== auth.company?.id && auth.companies.some((c) => c.id === n.company_id)) {
      auth.switchCompany(n.company_id)
    }
    if (n.link) await navigateTo(n.link)
  }
}
