/**
 * The portal's colour theme: a white "light" look (default) or the dark glass look.
 * Kept in a cookie so the server renders the right theme and there is no flash.
 */
export function usePortalTheme() {
  const theme = useCookie<'light' | 'dark'>('sp_theme', { default: () => 'light', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  const dark = computed(() => theme.value === 'dark')
  const toggle = () => { theme.value = dark.value ? 'light' : 'dark' }
  return { theme, dark, toggle }
}
