<script setup lang="ts">
import type { DeletionBlocker, PrivacyOverview, PrivacyRequestView } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('privacy.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const config = useRuntimeConfig()
const { token } = useSessionCookies()

const { data: overview, refresh } = await useAsyncData('account-privacy', async () => (await api<PrivacyOverview>('/account/privacy', { company: false })).data)

const error = ref<ApiError | null>(null)
const notice = ref<string | null>(null)
const busy = ref(false)

async function run(fn: () => Promise<unknown>, ok?: string) {
  busy.value = true
  error.value = null
  notice.value = null
  try {
    await fn()
    if (ok) notice.value = ok
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

// ---- Marketing ----
function setMarketing(on: boolean) {
  run(() => api('/account/privacy/marketing', { method: 'PUT', company: false, body: { opt_in: on } }), t('common.saved'))
}

// ---- Data export ----
const exportPending = computed(() => !!overview.value?.exports.some((e) => e.status === 'pending' || e.status === 'processing'))

function requestExport() {
  run(() => api('/account/privacy/exports', { method: 'POST', company: false }), t('privacy.exportRequested'))
}

const downloading = ref<string | null>(null)
async function download(e: PrivacyRequestView) {
  downloading.value = e.id
  error.value = null
  try {
    const blob = await $fetch<Blob>(`/account/privacy/exports/${e.id}/download`, {
      baseURL: config.public.apiBase,
      responseType: 'blob',
      headers: { Accept: 'application/zip', ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}) },
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `saniyaparts-data-${e.created_at.slice(0, 10)}.zip`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    await refresh()
    notice.value = t('privacy.downloadFailed')
  } finally {
    downloading.value = null
  }
}

const size = (bytes: number | null) => (bytes == null ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

// ---- Account deletion ----
const showDelete = ref(false)
const password = ref('')
const reason = ref('')
const blockers = ref<DeletionBlocker[]>([])
const allBlockers = computed(() => (blockers.value.length ? blockers.value : overview.value?.deletion_blockers ?? []))

async function requestDeletion() {
  busy.value = true
  error.value = null
  notice.value = null
  try {
    await api('/account/privacy/deletion', { method: 'POST', company: false, body: { password: password.value, reason: reason.value || null } })
    password.value = ''
    reason.value = ''
    showDelete.value = false
    blockers.value = []
    await Promise.all([refresh(), auth.fetchMe()])
  } catch (e) {
    const err = e as ApiError
    const metaBlockers = (err.meta as { blockers?: DeletionBlocker[] } | undefined)?.blockers
    if (metaBlockers?.length) blockers.value = metaBlockers
    error.value = err
  } finally {
    busy.value = false
  }
}

function cancelDeletion() {
  run(async () => {
    await api('/account/privacy/deletion', { method: 'DELETE', company: false })
    await auth.fetchMe()
  }, t('privacy.deletionCancelled'))
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('privacy.title') }}</h1>
      <p class="text-sm text-slate-500">
        {{ $t('privacy.sub') }}
        <NuxtLink to="/legal/privacy" class="font-medium text-brand-600 hover:underline">{{ $t('legal.privacy') }}</NuxtLink>
        ·
        <NuxtLink to="/legal/terms" class="font-medium text-brand-600 hover:underline">{{ $t('legal.terms') }}</NuxtLink>
      </p>
    </div>

    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ error.first('password') || error.message }}</p>
    <p v-if="notice" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success" aria-live="polite">{{ notice }}</p>

    <template v-if="overview">
      <!-- Marketing -->
      <section class="card space-y-2">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="font-semibold">{{ $t('privacy.marketingTitle') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('privacy.marketingText') }}</p>
          </div>
          <label class="flex shrink-0 items-center gap-2 text-sm">
            <input
              type="checkbox"
              class="size-4"
              :checked="overview.marketing"
              :disabled="busy"
              @change="setMarketing(($event.target as HTMLInputElement).checked)"
            />
            {{ overview.marketing ? $t('prefs.on') : $t('prefs.off') }}
          </label>
        </div>
      </section>

      <!-- Export -->
      <section class="card space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-semibold">{{ $t('privacy.exportTitle') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('privacy.exportText') }}</p>
          </div>
          <button class="btn-primary" :disabled="busy || exportPending" @click="requestExport">
            {{ exportPending ? $t('privacy.exportPreparing') : $t('privacy.exportRequest') }}
          </button>
        </div>
        <ul v-if="overview.exports.length" class="divide-y divide-slate-100 rounded-lg border border-slate-100 text-sm">
          <li v-for="e in overview.exports" :key="e.id" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span>
              {{ formatDate(e.created_at, locale) }}
              <span class="ms-2 text-xs text-slate-500">{{ $t(`privacy.status.${e.status}`) }}</span>
              <span v-if="e.status === 'ready' && e.expires_at" class="ms-2 text-xs text-slate-400">{{ $t('privacy.expires', { date: formatDate(e.expires_at, locale) }) }}</span>
            </span>
            <button v-if="e.status === 'ready'" class="btn-ghost text-sm" :disabled="downloading === e.id" @click="download(e)">
              {{ $t('privacy.download') }} <span class="text-xs text-slate-400">{{ size(e.file_size) }}</span>
            </button>
          </li>
        </ul>
      </section>

      <!-- Deletion -->
      <section class="card space-y-3 border-danger/30">
        <div>
          <h2 class="font-semibold text-danger">{{ $t('privacy.deleteTitle') }}</h2>
          <p class="text-sm text-slate-500">{{ $t('privacy.deleteText', { days: overview.grace_days }) }}</p>
        </div>

        <div v-if="overview.deletion" class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          <span>{{ $t('privacy.deletionBanner', { date: formatDate(overview.deletion.scheduled_for ?? '', locale) }) }}</span>
          <button class="btn-ghost text-sm" :disabled="busy" @click="cancelDeletion">{{ $t('privacy.cancelDeletion') }}</button>
        </div>

        <template v-else>
          <div v-if="allBlockers.length" class="space-y-1 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
            <p class="font-medium">{{ $t('privacy.blockedTitle') }}</p>
            <ul class="list-disc ps-5">
              <li v-for="b in allBlockers" :key="b.code">
                {{ $t(`privacy.blocker.${b.code}`) }}
                <span v-if="b.companies.length" class="text-warning">({{ b.companies.join(', ') }})</span>
              </li>
            </ul>
          </div>

          <button v-if="!showDelete" class="btn-ghost text-danger" :disabled="allBlockers.length > 0" @click="showDelete = true">
            {{ $t('privacy.deleteStart') }}
          </button>

          <form v-else class="space-y-3" @submit.prevent="requestDeletion">
            <p class="text-sm text-slate-600">{{ $t('privacy.deleteKept') }}</p>
            <div>
              <label class="label" for="del-password">{{ $t('privacy.confirmPassword') }}</label>
              <input id="del-password" v-model="password" type="password" class="input" autocomplete="current-password" required />
            </div>
            <div>
              <label class="label" for="del-reason">{{ $t('privacy.reason') }}</label>
              <textarea id="del-reason" v-model="reason" class="input" rows="2" maxlength="500" />
            </div>
            <div class="flex gap-2">
              <button class="btn-primary bg-rose-600 hover:bg-rose-700" :disabled="busy || !password">{{ $t('privacy.deleteConfirm') }}</button>
              <button type="button" class="btn-ghost" @click="showDelete = false">{{ $t('common.cancel') }}</button>
            </div>
          </form>
        </template>
      </section>
    </template>
  </div>
</template>
