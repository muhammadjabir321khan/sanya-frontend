<script setup lang="ts">
import { Loader2, Mail } from 'lucide-vue-next'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'auth', middleware: 'guest' })
const { t } = useI18n()
useSeoMeta({ title: () => t('auth.loginTitle'), robots: 'noindex' })

const auth = useAuthStore()
const route = useRoute()
const form = reactive({ login: '', password: '' })
const error = ref<ApiError | null>(null)
const busy = ref(false)

async function submit() {
  busy.value = true
  error.value = null
  try {
    await auth.login(form.login, form.password)
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : auth.homePath
    await navigateTo(redirect)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="glass-panel rounded-[28px] p-7 sm:p-9">
    <h1 class="text-2xl font-semibold tracking-tight text-white">{{ $t('auth.welcomeBack') }}</h1>
    <p class="mt-1.5 text-sm text-white/55">{{ $t('auth.loginSub') }}</p>

    <form class="mt-7 space-y-5" novalidate @submit.prevent="submit">
      <p v-if="error && !error.first('login')" role="alert" class="rounded-xl border border-danger-dot/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{{ error.message }}</p>

      <div>
        <label class="label" for="login">{{ $t('auth.login') }}</label>
        <div class="relative">
          <Mail class="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id="login"
            v-model="form.login"
            class="input auth-input ps-10"
            autocomplete="username"
            :placeholder="$t('auth.loginPlaceholder')"
            :aria-invalid="!!error?.first('login') || undefined"
            :aria-describedby="error?.first('login') ? 'login-error' : undefined"
            required
          >
        </div>
        <p v-if="error?.first('login')" id="login-error" class="field-error">{{ error.first('login') }}</p>
      </div>

      <div>
        <div class="mb-1 flex items-baseline justify-between gap-3">
          <label class="label mb-0" for="password">{{ $t('auth.password') }}</label>
          <NuxtLink to="/forgot-password" class="text-xs text-white/55 transition hover:text-white">{{ $t('auth.forgot') }}</NuxtLink>
        </div>
        <PasswordInput id="password" v-model="form.password" autocomplete="current-password" />
      </div>

      <button class="btn-primary h-11 w-full rounded-xl text-[15px]" :disabled="busy">
        <Loader2 v-if="busy" class="size-4 animate-spin" aria-hidden="true" />
        {{ $t('auth.submitLogin') }}
      </button>
    </form>

    <p class="mt-7 border-t border-white/10 pt-6 text-center text-sm text-white/60">
      {{ $t('auth.noAccount') }}
      <NuxtLink :to="{ path: '/register', query: route.query.redirect ? { redirect: route.query.redirect } : undefined }" class="font-medium text-lime hover:underline">{{ $t('nav.register') }}</NuxtLink>
    </p>
  </div>
</template>
