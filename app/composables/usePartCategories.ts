import type { PartCategory } from '~/types/api'

/**
 * The part category tree in the current UI language. Keyed by locale so switching language
 * fetches the translated names instead of reusing the cached ones.
 */
export function usePartCategories() {
  const api = useApi()
  const { locale } = useI18n()
  return useAsyncData(
    () => `part-categories-${locale.value}`,
    async () => (await api<PartCategory[]>('/catalogue/categories', { company: false })).data,
    { default: () => [] as PartCategory[] },
  )
}
