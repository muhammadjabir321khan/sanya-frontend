<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'auth', middleware: 'guest' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('auth.registerTitle') })

const auth = useAuthStore()
const route = useRoute()
// ?email= comes from the footer sign-up box.
const form = reactive({ name: '', email: typeof route.query.email === 'string' ? route.query.email.slice(0, 150) : '', phone: '+971', password: '', password_confirmation: '' })
// Consent to the terms and privacy policy is required (UAE PDPL); marketing messages are optional.
const acceptTerms = ref(false)
const marketing = ref(false)
const error = ref<ApiError | null>(null)
const busy = ref(false)

async function submit() {
  busy.value = true
  error.value = null
  try {
    await auth.register({ ...form, locale: locale.value, accept_terms: acceptTerms.value, marketing_opt_in: marketing.value })
    // Invitees come back to the invitation instead of registering a new business.
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : null
    await navigateTo(redirect ?? '/onboarding/company')
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

const fields = [
  { key: 'name', type: 'text', autocomplete: 'name' },
  { key: 'email', type: 'email', autocomplete: 'email' },
  { key: 'phone', type: 'tel', autocomplete: 'tel' },
  { key: 'password', type: 'password', autocomplete: 'new-password' },
  { key: 'password_confirmation', type: 'password', autocomplete: 'new-password' },
] as const

const labelKey = (k: string) => (k === 'password_confirmation' ? 'auth.passwordConfirm' : `auth.${k}`)
</script>

<template>
  <div class="glass-panel rounded-[28px] p-7 sm:p-9">
    <h1 class="text-2xl font-semibold tracking-tight text-white">{{ $t('auth.registerTitle') }}</h1>
    <p class="mt-1.5 text-sm text-white/55">{{ $t('auth.registerSub') }}</p>

    <form class="mt-7 space-y-4" novalidate @submit.prevent="submit">
      <p v-if="error && error.status !== 422" role="alert" class="rounded-xl border border-danger-dot/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{{ error.message }}</p>

      <div v-for="f in fields" :key="f.key">
        <label class="label" :for="f.key">{{ $t(labelKey(f.key)) }}</label>
        <PasswordInput
          v-if="f.type === 'password'"
          :id="f.key"
          v-model="form[f.key]"
          :autocomplete="f.autocomplete"
          :invalid="!!error?.first(f.key)"
        />
        <input
          v-else
          :id="f.key"
          v-model="form[f.key]"
          :type="f.type"
          class="input auth-input"
          :autocomplete="f.autocomplete"
          :dir="f.key === 'phone' ? 'ltr' : undefined"
          :aria-invalid="!!error?.first(f.key) || undefined"
          required
        >
        <p v-if="f.key === 'phone' && !error?.first('phone')" class="mt-1 text-xs text-slate-500">{{ $t('auth.phoneHint') }}</p>
        <p v-if="error?.first(f.key)" class="field-error">{{ error.first(f.key) }}</p>
      </div>

      <div class="space-y-2.5 pt-1 text-sm">
        <label class="flex items-start gap-2.5 text-white/75">
          <input v-model="acceptTerms" type="checkbox" class="mt-0.5 size-4 accent-lime" required>
          <i18n-t keypath="legal.agree" tag="span">
            <template #terms><NuxtLink to="/legal/terms" target="_blank" class="font-medium text-white underline decoration-white/30 hover:decoration-white">{{ $t('legal.terms') }}</NuxtLink></template>
            <template #privacy><NuxtLink to="/legal/privacy" target="_blank" class="font-medium text-white underline decoration-white/30 hover:decoration-white">{{ $t('legal.privacy') }}</NuxtLink></template>
          </i18n-t>
        </label>
        <p v-if="error?.first('accept_terms')" class="field-error">{{ error.first('accept_terms') }}</p>
        <label class="flex items-start gap-2.5 text-white/55">
          <input v-model="marketing" type="checkbox" class="mt-0.5 size-4 accent-lime">
          <span>{{ $t('legal.marketingOptIn') }}</span>
        </label>
      </div>

      <button class="btn-primary h-11 w-full rounded-xl text-[15px]" :disabled="busy">
        <Loader2 v-if="busy" class="size-4 animate-spin" aria-hidden="true" />
        {{ $t('auth.submitRegister') }}
      </button>
    </form>

    <p class="mt-7 border-t border-white/10 pt-6 text-center text-sm text-white/60">
      {{ $t('auth.haveAccount') }}
      <NuxtLink :to="{ path: '/login', query: route.query.redirect ? { redirect: route.query.redirect } : undefined }" class="font-medium text-lime hover:underline">{{ $t('nav.login') }}</NuxtLink>
    </p>
  </div>
</template>
