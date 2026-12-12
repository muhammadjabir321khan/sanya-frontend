<script setup lang="ts">
// Reminders shown at the top of portal pages until the account is fully verified.
const auth = useAuthStore()
const api = useApi()
const route = useRoute()
const emailSent = ref(false)

async function resendEmail() {
  try {
    await api('/auth/email/verification-notification', { method: 'POST', company: false })
  } finally {
    emailSent.value = true
  }
}

const status = computed(() => auth.company?.verification_status)
const { locale } = useI18n()
const expiresAt = computed(() => formatDate(auth.session?.expires_at ?? null, locale.value))
</script>

<template>
  <div v-if="auth.limited" class="mb-6">
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
      <span>{{ $t('quoteLink.banner', { name: auth.user?.name ?? '', until: expiresAt }) }}</span>
      <button type="button" class="font-medium underline" @click="auth.upgradeSession(route.fullPath)">{{ $t('quoteLink.fullAccess') }}</button>
    </div>
  </div>
  <div v-else class="mb-6 space-y-2">
    <div
      v-if="auth.deletionScheduledFor"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
      role="alert"
    >
      <span>{{ $t('privacy.deletionBanner', { date: formatDate(auth.deletionScheduledFor, locale) }) }}</span>
      <NuxtLink v-if="route.path !== '/settings/privacy'" to="/settings/privacy" class="font-medium underline">{{ $t('privacy.manage') }}</NuxtLink>
    </div>
    <div
      v-if="auth.user && !auth.user.phone_verified && route.path !== '/account/verify-phone'"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-info/30 bg-info-soft px-4 py-3 text-sm text-info"
    >
      <span>{{ $t('account.phoneBanner') }}</span>
      <NuxtLink :to="{ path: '/account/verify-phone', query: { redirect: route.fullPath } }" class="font-medium underline">
        {{ $t('account.verifyNow') }}
      </NuxtLink>
    </div>

    <div
      v-if="auth.user && !auth.user.email_verified"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-surface px-4 py-3 text-sm text-slate-700"
    >
      <span>{{ $t('account.emailBanner', { email: auth.user.email }) }}</span>
      <span v-if="emailSent" class="text-success">{{ $t('account.emailSent') }}</span>
      <button v-else type="button" class="font-medium underline" @click="resendEmail">{{ $t('account.resendEmail') }}</button>
    </div>

    <div
      v-if="status && status !== 'verified'"
      class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm"
      :class="status === 'rejected' || status === 'suspended' ? 'border-danger/30 bg-danger-soft text-danger' : 'border-warning/30 bg-warning-soft text-warning'"
    >
      <span>{{ $t(`verification.${status}`) }}</span>
      <NuxtLink v-if="auth.can('company.update') && route.path !== '/settings/company'" to="/settings/company" class="font-medium underline">
        {{ $t('company.title') }}
      </NuxtLink>
    </div>
  </div>
</template>
