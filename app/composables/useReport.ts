import type { ApiError } from '~/utils/api-error'

/**
 * Loads /reports/{kind} for a date range and downloads the same report as CSV.
 * The default range is the last 12 months, the same as the API's.
 */
export function useReport<T>(kind: 'supplier' | 'garage') {
  const api = useApi()
  const auth = useAuthStore()
  const config = useRuntimeConfig()
  const { token, companyId } = useSessionCookies()

  const to = new Date()
  const from = new Date(to.getFullYear(), to.getMonth() - 11, 1, 12)
  const period = ref({ from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) })

  // The error travels in the async-data payload: a plain ref set during SSR would not reach the browser.
  const { data, pending } = useAsyncData(
    () => `report-${kind}-${auth.company?.id}-${period.value.from}-${period.value.to}`,
    async () => {
      try {
        const res = await api<T>(`/reports/${kind}`, { query: period.value })
        return { report: res.data, meta: res.meta, error: null }
      } catch (e) {
        const err = e as ApiError
        return { report: null, meta: {} as Record<string, unknown>, error: { status: err.status, message: err.message } }
      }
    },
    { watch: [period, () => auth.company?.id] },
  )
  const error = computed(() => data.value?.error ?? null)

  const csvBusy = ref(false)
  async function downloadCsv() {
    csvBusy.value = true
    try {
      const blob = await $fetch<Blob>(`/reports/${kind}`, {
        baseURL: config.public.apiBase,
        query: { ...period.value, format: 'csv' },
        responseType: 'blob',
        headers: {
          Accept: 'text/csv',
          ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}),
          ...(companyId.value ? { 'X-Company-Id': companyId.value } : {}),
        },
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${kind}-report-${period.value.from}-${period.value.to}.csv`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } finally {
      csvBusy.value = false
    }
  }

  return { period, data, pending, error, csvBusy, downloadCsv }
}
