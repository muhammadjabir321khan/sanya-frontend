/** Single definition of the session cookies so every caller shares the same options. */
export function useSessionCookies() {
  const secure = !import.meta.dev
  return {
    token: useCookie<string | null>('sp_token', { sameSite: 'lax', secure, maxAge: 60 * 60 * 24 * 30 }),
    companyId: useCookie<string | null>('sp_company', { sameSite: 'lax', secure, maxAge: 60 * 60 * 24 * 365 }),
  }
}
