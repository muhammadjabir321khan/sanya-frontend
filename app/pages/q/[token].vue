<script setup lang="ts">
import type { QuoteLinkSession } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/**
 * Secure quotation link from WhatsApp or email. The exchange runs in the browser only, so link
 * previews (which fetch the page server-side) never open a session.
 */
const { t } = useI18n()
useSeoMeta({ title: () => t('quoteLink.title'), robots: 'noindex, nofollow' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const token = String(route.params.token)

const failure = ref<'expired' | 'forbidden' | 'error' | null>(null)
const message = ref('')

onMounted(async () => {
  if (!/^[A-Za-z0-9]{40}$/.test(token)) {
    failure.value = 'expired'
    return
  }
  try {
    const { data } = await api<QuoteLinkSession>(`/quote-links/${token}`, { method: 'POST', company: false })
    if (data.same_user) {
      if (!auth.companies.some((c) => c.id === data.company_id)) await auth.fetchMe()
      auth.switchCompany(data.company_id)
    } else if (data.token) {
      await auth.adoptLinkSession(data.token, data.company_id)
    }
    await navigateTo(`/supplier/rfqs/${data.rfq_id}`, { replace: true })
  } catch (e) {
    const err = e as ApiError
    failure.value = err.status === 410 ? 'expired' : err.status === 403 ? 'forbidden' : 'error'
    message.value = err.message
  }
})
definePageMeta({ layout: 'auth' })
</script>

<template>
  <div>
    <div class="glass-panel space-y-4 rounded-[28px] p-7 text-center sm:p-9">
      <template v-if="!failure">
        <div class="mx-auto size-8 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" aria-hidden="true" />
        <p class="text-slate-700" role="status">{{ $t('quoteLink.opening') }}</p>
      </template>
      <template v-else>
        <h1 class="text-2xl font-semibold tracking-tight">{{ $t(`quoteLink.${failure}Title`) }}</h1>
        <p class="text-sm text-slate-600">{{ failure === 'error' ? message : $t(`quoteLink.${failure}Text`) }}</p>
        <NuxtLink :to="{ path: '/login', query: { redirect: '/supplier/rfqs' } }" class="btn-primary inline-flex">{{ $t('nav.login') }}</NuxtLink>
      </template>
    </div>
  </div>
</template>
