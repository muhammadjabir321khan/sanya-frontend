<script setup lang="ts">
import { ArrowLeft, Loader2, Mail, MailCheck } from 'lucide-vue-next'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'auth', middleware: 'guest' })
const { t } = useI18n()
useSeoMeta({ title: () => t('auth.forgotTitle'), robots: 'noindex' })

const api = useApi()
const email = ref('')
const sent = ref(false)
const error = ref<ApiError | null>(null)
const busy = ref(false)

// The API answers the same whether or not the email has an account, so nothing leaks here.
async function submit() {
  busy.value = true
  error.value = null
  try {
    await api('/auth/forgot-password', { method: 'POST', body: { email: email.value } })
    sent.value = true
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="glass-panel rounded-[28px] p-7 sm:p-9">
    <template v-if="!sent">
      <h1 class="text-2xl font-semibold tracking-tight text-white">{{ $t('auth.forgotTitle') }}</h1>
      <p class="mt-1.5 text-sm text-white/55">{{ $t('auth.forgotSub') }}</p>

      <form class="mt-7 space-y-5" novalidate @submit.prevent="submit">
        <p v-if="error && !error.first('email')" role="alert" class="rounded-xl border border-danger-dot/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">{{ error.message }}</p>
        <div>
          <label class="label" for="email">{{ $t('auth.email') }}</label>
          <div class="relative">
            <Mail class="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input id="email" v-model="email" type="email" class="input auth-input ps-10" autocomplete="email" :aria-invalid="!!error?.first('email') || undefined" required>
          </div>
          <p v-if="error?.first('email')" class="field-error">{{ error.first('email') }}</p>
        </div>
        <button class="btn-primary h-11 w-full rounded-xl text-[15px]" :disabled="busy || !email">
          <Loader2 v-if="busy" class="size-4 animate-spin" aria-hidden="true" />
          {{ $t('auth.sendLink') }}
        </button>
      </form>
    </template>

    <div v-else class="text-center" role="status">
      <span class="mx-auto grid size-12 place-items-center rounded-full bg-lime text-[#1d2405]"><MailCheck class="size-5" aria-hidden="true" /></span>
      <h1 class="mt-4 text-xl font-semibold text-white">{{ $t('auth.checkEmail') }}</h1>
      <p class="mt-2 text-sm text-white/60">{{ $t('auth.linkSent', { email }) }}</p>
      <button type="button" class="mt-5 text-sm text-white/60 underline decoration-white/30 hover:text-white" @click="sent = false">{{ $t('auth.tryAnother') }}</button>
    </div>

    <p class="mt-7 border-t border-white/10 pt-6 text-center text-sm">
      <NuxtLink to="/login" class="inline-flex items-center gap-1.5 text-white/60 hover:text-white">
        <ArrowLeft class="size-4 rtl:rotate-180" aria-hidden="true" />{{ $t('auth.backToLogin') }}
      </NuxtLink>
    </p>
  </div>
</template>
