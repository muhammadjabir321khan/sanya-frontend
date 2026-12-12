/**
 * Invoices are PDFs behind auth, so they are fetched with the bearer token and company header
 * and handed to the browser as a download.
 */
export function useInvoice() {
  const config = useRuntimeConfig()
  const { token, companyId } = useSessionCookies()
  const busy = ref(false)

  async function download(path: string, filename: string) {
    busy.value = true
    try {
      const blob = await $fetch<Blob>(path, {
        baseURL: config.public.apiBase,
        responseType: 'blob',
        headers: {
          Accept: 'application/pdf',
          ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}),
          ...(companyId.value ? { 'X-Company-Id': companyId.value } : {}),
        },
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${filename}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } finally {
      busy.value = false
    }
  }

  return { download, busy }
}
