import { defineStore } from 'pinia'
import type { AuthPayload, Company, ConsentRequired, SessionInfo, User } from '~/types/api'

/**
 * Session state. The token and active company live in cookies so SSR requests
 * are authenticated too. The active company is only a *preference*: the API
 * re-verifies membership on every request.
 */
export const useAuthStore = defineStore('auth', () => {
  const api = useApi()
  const { token, companyId } = useSessionCookies()

  const user = ref<User | null>(null)
  const session = ref<SessionInfo | null>(null)
  /** New terms / privacy versions to accept (UAE PDPL), and a pending account deletion. */
  const consentsRequired = ref<ConsentRequired[]>([])
  const deletionScheduledFor = ref<string | null>(null)

  /** Signed in through a secure quote link: only that RFQ is reachable. */
  const limited = computed(() => !!session.value?.limited)

  const isLoggedIn = computed(() => !!token.value && !!user.value)
  const companies = computed<Company[]>(() => user.value?.companies ?? [])
  const company = computed<Company | null>(
    () => companies.value.find((c) => c.id === companyId.value) ?? companies.value[0] ?? null,
  )

  /** Where to send the user after login, based on what the active company can do. */
  const homePath = computed(() => {
    const c = company.value
    if (!c) return '/onboarding/company'
    if (c.capabilities.can_deliver && !c.capabilities.can_sell) return '/delivery'
    if (c.capabilities.can_sell) return '/supplier'
    return '/garage'
  })

  function setSession(payload: AuthPayload) {
    token.value = payload.token
    user.value = payload.user
    session.value = null
    if (!companies.value.some((c) => c.id === companyId.value)) {
      companyId.value = companies.value[0]?.id ?? null
    }
  }

  async function login(login: string, password: string) {
    const res = await api<AuthPayload>('/auth/login', { method: 'POST', body: { login, password, device_name: 'web' }, company: false })
    setSession(res.data)
    await fetchMe() // pending consents and deletion state come with /auth/me
  }

  async function register(body: Record<string, unknown>) {
    const res = await api<AuthPayload>('/auth/register', { method: 'POST', body: { ...body, device_name: 'web' }, company: false })
    setSession(res.data)
  }

  async function fetchMe() {
    if (!token.value) return
    try {
      // Pass the token explicitly: useApi's own cookie ref is not updated synchronously after login.
      const res = await api<User>('/auth/me', { company: false, headers: { Authorization: `Bearer ${token.value}` } })
      user.value = res.data
      session.value = (res.meta.session as SessionInfo | undefined) ?? null
      consentsRequired.value = (res.meta.consents_required as ConsentRequired[] | undefined) ?? []
      deletionScheduledFor.value = (res.meta.deletion_scheduled_for as string | null | undefined) ?? null
    } catch {
      token.value = null
      user.value = null
      session.value = null
    }
  }

  /** Take over the short session a quote link hands out, for the link's company. */
  async function adoptLinkSession(linkToken: string, company: string) {
    token.value = linkToken
    companyId.value = company
    await fetchMe()
  }

  /** Leave a quote-link session and sign in properly, coming back to `redirect`. */
  async function upgradeSession(redirect: string) {
    try {
      await api('/auth/logout', { method: 'POST', company: false })
    } catch {
      // The short token may already have expired.
    } finally {
      token.value = null
      user.value = null
      session.value = null
      await navigateTo({ path: '/login', query: { redirect } })
    }
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST', company: false })
    } finally {
      token.value = null
      user.value = null
      session.value = null
      await navigateTo('/login')
    }
  }

  function switchCompany(id: string) {
    if (companies.value.some((c) => c.id === id)) companyId.value = id
  }

  /** Add or replace a company returned by the API and make it active. */
  function addCompany(c: Company) {
    if (user.value) user.value.companies = [...companies.value.filter((x) => x.id !== c.id), c]
    companyId.value = c.id
  }

  function setUser(u: User) {
    user.value = u
  }

  /** Permission check for the active company (UI only; the API enforces it). */
  function can(permission: string): boolean {
    const perms = company.value?.membership?.permissions ?? []
    return perms.includes('*') || perms.includes(permission)
  }

  return {
    user, token, companyId, session, limited, isLoggedIn, companies, company, homePath, consentsRequired, deletionScheduledFor,
    login, register, fetchMe, logout, switchCompany, addCompany, setUser, can, adoptLinkSession, upgradeSession,
  }
})
