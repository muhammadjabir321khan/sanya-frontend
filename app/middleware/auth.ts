/**
 * Protect portal pages. Usage in a page:
 *   definePageMeta({ middleware: 'auth', requires: 'can_sell' })
 * `requires` checks the active company's capability (UX only; the API enforces access).
 */
export default defineNuxtRouteMiddleware((to) => {
  const auth = useAuthStore()

  if (!auth.isLoggedIn) {
    return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
  }

  if (to.meta.needsCompany && !auth.company) return navigateTo('/onboarding/company')

  const requires = to.meta.requires
  if (!requires) return

  if (!auth.company) return navigateTo('/onboarding/company')
  if (!auth.company.capabilities[requires]) return navigateTo(auth.homePath)
})
