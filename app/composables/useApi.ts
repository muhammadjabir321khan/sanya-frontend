import type { NitroFetchOptions } from 'nitropack'
import type { ApiEnvelope } from '~/types/api'
import { toApiError } from '~/utils/api-error'

type Options = NitroFetchOptions<string> & { company?: boolean }

/**
 * Typed client for the Laravel API (/api/v1). Adds the bearer token, the active
 * company header (verified server-side) and the UI locale, and unwraps the envelope.
 *
 *   const { data } = await useApi()<Company[]>('/companies')
 */
export function useApi() {
  const config = useRuntimeConfig()
  const { token, companyId } = useSessionCookies()
  const { locale } = useNuxtApp().$i18n
  // During SSR every API call comes from this server: pass the visitor's IP on (the API trusts
  // X-Forwarded-For from private addresses only) and use the internal API address when set.
  const event = import.meta.server ? useRequestEvent() : undefined
  const baseURL = (import.meta.server && config.apiBaseServer) || config.public.apiBase

  return async <T>(path: string, opts: Options = {}): Promise<ApiEnvelope<T>> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Accept-Language': locale.value,
      ...(opts.headers as Record<string, string> | undefined),
    }
    // An explicit Authorization header wins: right after login this composable's cookie ref can still hold the old value.
    if (token.value && !headers.Authorization) headers.Authorization = `Bearer ${token.value}`
    if (opts.company !== false && companyId.value) headers['X-Company-Id'] = companyId.value
    if (event) {
      const forwarded = [event.node.req.headers['x-forwarded-for'], event.node.req.socket?.remoteAddress].flat().filter(Boolean).join(', ')
      if (forwarded) headers['X-Forwarded-For'] = forwarded
    }

    try {
      return await $fetch<ApiEnvelope<T>>(path, { ...opts, baseURL, headers } as never)
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 401 && token.value) {
        token.value = null
        if (import.meta.client) await navigateTo('/login')
      }
      throw err
    }
  }
}
