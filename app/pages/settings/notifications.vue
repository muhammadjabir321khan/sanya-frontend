<script setup lang="ts">
import type { NotificationChannel, NotificationPreferences } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t } = useI18n()
useSeoMeta({ title: () => t('prefs.title'), robots: 'noindex' })

const api = useApi()
const route = useRoute()

const { data: prefs } = await useAsyncData('notification-preferences', async () => (await api<NotificationPreferences>('/notification-preferences', { company: false })).data)

const saving = ref(false)
const saved = ref(false)
const error = ref<ApiError | null>(null)

/** WhatsApp can only be chosen per category when the number is verified and WhatsApp is on. */
const whatsappUsable = computed(() => !!prefs.value?.whatsapp.available && !!prefs.value.whatsapp.phone_verified && prefs.value.whatsapp.enabled)

const isLocked = (key: string, channel: NotificationChannel) => !!prefs.value?.categories.find((c) => c.key === key)?.locked.includes(channel)

async function save(body: Record<string, unknown>) {
  saving.value = true
  saved.value = false
  error.value = null
  try {
    prefs.value = (await api<NotificationPreferences>('/notification-preferences', { method: 'PUT', company: false, body })).data
    saved.value = true
    setTimeout(() => (saved.value = false), 2000)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    saving.value = false
  }
}

function toggle(key: string, channel: NotificationChannel, on: boolean) {
  save({ preferences: { [key]: { [channel]: on } } })
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('prefs.title') }}</h1>
      <p class="text-sm text-slate-500">{{ $t('prefs.sub') }}</p>
    </div>

    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.message }}</p>

    <template v-if="prefs">
      <section v-if="prefs.whatsapp.available" class="card space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-semibold">{{ $t('prefs.whatsappTitle') }}</h2>
            <p class="text-sm text-slate-500">
              <template v-if="prefs.whatsapp.phone">{{ $t('prefs.whatsappTo') }} <bdi dir="ltr">{{ prefs.whatsapp.phone }}</bdi></template>
              <template v-else>{{ $t('prefs.noPhone') }}</template>
            </p>
          </div>
          <label v-if="prefs.whatsapp.phone_verified" class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              class="size-4"
              :checked="prefs.whatsapp.enabled"
              :disabled="saving"
              @change="save({ whatsapp_enabled: ($event.target as HTMLInputElement).checked })"
            />
            {{ prefs.whatsapp.enabled ? $t('prefs.on') : $t('prefs.off') }}
          </label>
        </div>
        <div
          v-if="!prefs.whatsapp.phone_verified"
          class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-info/30 bg-info-soft px-3 py-2 text-sm text-info"
        >
          <span>{{ $t('prefs.verifyFirst') }}</span>
          <NuxtLink :to="{ path: '/account/verify-phone', query: { redirect: route.fullPath } }" class="font-medium underline">{{ $t('account.verifyNow') }}</NuxtLink>
        </div>
        <p v-else-if="!prefs.whatsapp.enabled" class="text-sm text-warning">{{ $t('prefs.whatsappOff') }}</p>
        <p class="text-xs text-slate-400">{{ $t('prefs.stopHint') }}</p>
      </section>

      <section class="card overflow-x-auto p-0">
        <table class="dt">
          <thead>
            <tr>
              <th class="text-start">{{ $t('prefs.category') }}</th>
              <th class="text-center">{{ $t('prefs.inApp') }}</th>
              <th class="text-center">{{ $t('prefs.email') }}</th>
              <th v-if="prefs.whatsapp.available" class="text-center">WhatsApp</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in prefs.categories" :key="c.key">
              <td>
                <p class="font-medium">{{ $t(`prefs.cat.${c.key}`) }}</p>
                <p class="text-xs text-slate-500">{{ $t(`prefs.catHint.${c.key}`) }}</p>
              </td>
              <td class="text-center">
                <input type="checkbox" class="size-4" checked disabled :aria-label="`${$t(`prefs.cat.${c.key}`)} · ${$t('prefs.inApp')}`" />
              </td>
              <td class="text-center">
                <input
                  type="checkbox"
                  class="size-4"
                  :checked="c.mail"
                  :disabled="saving || isLocked(c.key, 'mail')"
                  :title="isLocked(c.key, 'mail') ? $t('prefs.locked') : undefined"
                  :aria-label="`${$t(`prefs.cat.${c.key}`)} · ${$t('prefs.email')}`"
                  @change="toggle(c.key, 'mail', ($event.target as HTMLInputElement).checked)"
                />
              </td>
              <td v-if="prefs.whatsapp.available" class="text-center">
                <input
                  type="checkbox"
                  class="size-4"
                  :checked="c.whatsapp && whatsappUsable"
                  :disabled="saving || !whatsappUsable || isLocked(c.key, 'whatsapp')"
                  :aria-label="`${$t(`prefs.cat.${c.key}`)} · WhatsApp`"
                  @change="toggle(c.key, 'whatsapp', ($event.target as HTMLInputElement).checked)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </section>
      <p class="text-xs text-slate-500" aria-live="polite">
        <span v-if="saved" class="text-success">{{ $t('common.saved') }}</span>
        <span v-else>{{ $t('prefs.inAppNote') }}</span>
      </p>
    </template>
  </div>
</template>
