<script setup lang="ts">
import type { User } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t } = useI18n()
useSeoMeta({ title: () => t('account.verifyPhoneTitle'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()

const code = ref('')
// Accounts without a number type it here; anyone can correct theirs before the code is sent.
const phone = ref(auth.user?.phone ?? '')
const editing = ref(!auth.user?.phone)
const sent = ref(false)
const cooldown = ref(0)
const error = ref<ApiError | null>(null)
const busy = ref(false)
let timer: ReturnType<typeof setInterval> | undefined

function startCooldown(seconds: number) {
  cooldown.value = seconds
  clearInterval(timer)
  timer = setInterval(() => {
    cooldown.value = Math.max(0, cooldown.value - 1)
    if (!cooldown.value) clearInterval(timer)
  }, 1000)
}
onBeforeUnmount(() => clearInterval(timer))

async function send() {
  busy.value = true
  error.value = null
  try {
    const body = editing.value ? { phone: phone.value.replace(/\s+/g, '') } : {}
    const res = await api<{ retry_after: number; phone: string }>('/auth/phone/send-otp', { method: 'POST', body, company: false })
    if (auth.user) auth.user.phone = res.data.phone
    editing.value = false
    sent.value = true
    startCooldown(res.data.retry_after)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

async function verify() {
  busy.value = true
  error.value = null
  try {
    const res = await api<User>('/auth/phone/verify', { method: 'POST', body: { code: code.value }, company: false })
    auth.setUser(res.data)
    const back = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : auth.homePath
    await navigateTo(back)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <div v-if="auth.user?.phone_verified" class="card text-sm text-success">{{ $t('account.phoneVerified') }}</div>

    <form v-else class="card space-y-4" @submit.prevent="sent ? verify() : send()">
      <h1 class="text-xl font-semibold">{{ $t('account.verifyPhoneTitle') }}</h1>
      <p v-if="editing" class="text-sm text-slate-600">{{ $t('account.enterPhoneSub') }}</p>
      <i18n-t v-else keypath="account.verifyPhoneSub" tag="p" class="text-sm text-slate-600" scope="global">
        <template #phone>
          <bdi dir="ltr" class="font-medium">{{ auth.user?.phone }}</bdi>
        </template>
      </i18n-t>
      <button v-if="!editing && !sent" type="button" class="text-sm font-medium text-brand-600 hover:underline" @click="editing = true">
        {{ $t('account.changePhone') }}
      </button>

      <p v-if="error && !error.first('code') && !(editing && error.first('phone'))" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {{ error.first('phone') ?? error.message }}
      </p>

      <div v-if="editing && !sent">
        <label class="label" for="phone">{{ $t('auth.phone') }}</label>
        <input id="phone" v-model="phone" class="input" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="+9715XXXXXXXX" required :aria-invalid="!!error?.first('phone')">
        <p v-if="error?.first('phone')" class="field-error">{{ error.first('phone') }}</p>
      </div>

      <template v-if="sent">
        <div>
          <label class="label" for="code">{{ $t('account.code') }}</label>
          <input
            id="code"
            v-model="code"
            class="input text-center text-lg tracking-[0.5em]"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            pattern="\d{6}"
            dir="ltr"
            required
          >
          <p v-if="error?.first('code')" class="field-error">{{ error.first('code') }}</p>
        </div>
        <button class="btn-primary w-full" :disabled="busy || code.length !== 6">{{ $t('account.verify') }}</button>
        <button type="button" class="btn-ghost w-full" :disabled="busy || cooldown > 0" @click="send">
          {{ cooldown ? $t('account.resendIn', { s: cooldown }) : $t('account.resend') }}
        </button>
      </template>

      <button v-else class="btn-primary w-full" :disabled="busy">{{ $t('account.sendCode') }}</button>
    </form>
  </div>
</template>
