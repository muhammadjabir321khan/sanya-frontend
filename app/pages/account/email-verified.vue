<script setup lang="ts">
// Landing page for the API's email verification redirect.
const route = useRoute()
const auth = useAuthStore()
const ok = computed(() => route.query.status === 'success')
const { t } = useI18n()
useSeoMeta({ title: () => (ok.value ? t('account.emailVerifiedTitle') : t('account.emailInvalidTitle')), robots: 'noindex' })

onMounted(() => {
  if (ok.value && auth.user) auth.user.email_verified = true
})
definePageMeta({ layout: 'auth' })
</script>

<template>
  <div>
    <div class="glass-panel space-y-3 rounded-[28px] p-7 text-center sm:p-9">
      <h1 class="text-2xl font-semibold tracking-tight">{{ ok ? $t('account.emailVerifiedTitle') : $t('account.emailInvalidTitle') }}</h1>
      <p class="text-sm text-slate-600">{{ ok ? $t('account.emailVerifiedText') : $t('account.emailInvalidText') }}</p>
      <NuxtLink :to="auth.isLoggedIn ? auth.homePath : '/login'" class="btn-primary">{{ $t('account.continue') }}</NuxtLink>
    </div>
  </div>
</template>
