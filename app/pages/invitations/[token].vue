<script setup lang="ts">
import type { Company } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

interface Preview {
  company: { name: string; business_type: string }
  role: string
  invited_by: string
  email_hint: string | null
  phone_hint: string | null
}

const { t } = useI18n()
useSeoMeta({ title: () => t('invite.title'), robots: 'noindex' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const token = String(route.params.token)

const { data: invite, error: loadError } = await useAsyncData(`invite-${token}`, async () =>
  (await api<Preview>(`/invitations/${token}`, { company: false })).data,
)

const busy = ref(false)
const error = ref<ApiError | null>(null)

async function accept() {
  busy.value = true
  error.value = null
  try {
    const res = await api<Company>(`/invitations/${token}/accept`, { method: 'POST', company: false })
    auth.addCompany(res.data)
    await navigateTo(auth.homePath)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

const here = computed(() => ({ redirect: route.fullPath }))
definePageMeta({ layout: 'auth' })
</script>

<template>
  <div>
    <div class="glass-panel space-y-4 rounded-[28px] p-7 sm:p-9">
      <h1 class="text-2xl font-semibold tracking-tight">{{ $t('invite.title') }}</h1>

      <p v-if="loadError || !invite" class="text-sm text-slate-600">{{ $t('invite.invalid') }}</p>

      <template v-else>
        <p>
          {{ $t('invite.join', { inviter: invite.invited_by, company: invite.company.name, role: $t(`team.roles.${invite.role}`) }) }}
        </p>
        <p class="text-sm text-slate-500">
          {{ $t('invite.sentTo', { contact: '' }) }}<bdi dir="ltr">{{ invite.email_hint ?? invite.phone_hint }}</bdi>
        </p>

        <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.message }}</p>

        <button v-if="auth.isLoggedIn" type="button" class="btn-primary w-full" :disabled="busy" @click="accept">{{ $t('invite.accept') }}</button>
        <template v-else>
          <p class="text-sm text-slate-600">{{ $t('invite.loginFirst') }}</p>
          <div class="flex gap-2">
            <NuxtLink :to="{ path: '/login', query: here }" class="btn-primary flex-1">{{ $t('nav.login') }}</NuxtLink>
            <NuxtLink :to="{ path: '/register', query: here }" class="btn-ghost flex-1">{{ $t('nav.register') }}</NuxtLink>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>
