<script setup lang="ts">
import { CalendarClock, Car, Repeat, Send, Trash2 } from 'lucide-vue-next'
import type { RfqRepeat, RfqTemplate } from '~/types/api'

/*
 * Request templates (roadmap A12): parts a garage or fleet orders again and again. "Use" makes a
 * draft to check and send; a repeating template makes that draft on its day and sends a reminder.
 * Nothing goes to suppliers until someone presses Send.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('procure.tpl.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()

const { data: templates, refresh } = await useAsyncData('rfq-templates', async () => (await api<RfqTemplate[]>('/rfq-templates')).data, { default: () => [] as RfqTemplate[] })
const canEdit = computed(() => auth.can('rfqs.create'))
const today = new Date().toISOString().slice(0, 10)

const busy = ref('')
const failure = ref('')
async function run(key: string, fn: () => Promise<unknown>) {
  busy.value = key
  failure.value = ''
  try {
    await fn()
  } catch (e) {
    const err = toApiError(e)
    failure.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = ''
  }
}
function use(tpl: RfqTemplate) {
  run(`use-${tpl.id}`, async () => {
    const res = await api<{ rfq_id: string }>(`/rfq-templates/${tpl.id}/use`, { method: 'POST' })
    await navigateTo(`/garage/rfqs/${res.data.rfq_id}`)
  })
}
function schedule(tpl: RfqTemplate, repeat: RfqRepeat, next?: string) {
  run(`rep-${tpl.id}`, async () => {
    await api(`/rfq-templates/${tpl.id}`, { method: 'PATCH', body: { repeat, ...(next ? { next_run_on: next } : {}) } })
    await refresh()
  })
}
function remove(tpl: RfqTemplate) {
  if (!confirm(t('procure.tpl.confirmDelete', { name: tpl.name }))) return
  run(`del-${tpl.id}`, async () => {
    await api(`/rfq-templates/${tpl.id}`, { method: 'DELETE' })
    await refresh()
  })
}
const repeats = ['none', 'weekly', 'fortnightly', 'monthly'] as const
</script>

<template>
  <div class="max-w-5xl space-y-5">
    <NuxtLink to="/garage/rfqs" class="text-sm text-brand-700 hover:underline">‹ {{ $t('nav.rfqs') }}</NuxtLink>
    <PageHeader :title="$t('procure.tpl.title')" :description="$t('procure.tpl.intro')" />
    <p v-if="failure" class="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">{{ failure }}</p>

    <EmptyState v-if="!templates.length" :icon="Repeat" :title="$t('procure.tpl.empty')" :description="$t('procure.tpl.emptyHint')" class="card" />
    <ul v-else class="space-y-3">
      <li v-for="tpl in templates" :key="tpl.id" class="card space-y-3">
        <div class="flex flex-wrap items-start gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold">{{ tpl.name }}</h2>
            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
              <span v-if="tpl.vehicle" class="inline-flex items-center gap-1"><Car class="size-4" aria-hidden="true" />{{ tpl.vehicle }}</span>
              <span>{{ $t('procure.tpl.parts', { n: tpl.items.length }, tpl.items.length) }}</span>
              <span v-if="tpl.audience === 'preferred'">{{ $t('procure.audience.preferred') }}</span>
            </p>
          </div>
          <button v-if="canEdit" type="button" class="btn-primary" :disabled="!!busy" @click="use(tpl)">
            <Send class="size-4" aria-hidden="true" />{{ busy === `use-${tpl.id}` ? $t('common.loading') : $t('procure.tpl.use') }}
          </button>
          <button v-if="canEdit" type="button" class="btn-ghost text-danger" :disabled="!!busy" :aria-label="$t('procure.tpl.delete', { name: tpl.name })" @click="remove(tpl)">
            <Trash2 class="size-4" aria-hidden="true" />
          </button>
        </div>
        <ul class="flex flex-wrap gap-2 text-sm">
          <li v-for="(i, k) in tpl.items" :key="k" class="rounded-md bg-slate-100 px-2 py-0.5">
            {{ i.quantity }} × {{ i.name }}<span v-if="i.oem_number" class="ms-1 font-mono text-xs text-slate-500" dir="ltr">{{ i.oem_number }}</span>
          </li>
        </ul>
        <div class="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3 text-sm">
          <div>
            <label class="label" :for="`rep-${tpl.id}`">{{ $t('procure.tpl.repeat') }}</label>
            <select :id="`rep-${tpl.id}`" :value="tpl.repeat" class="input w-auto" :disabled="!canEdit || !!busy" @change="schedule(tpl, ($event.target as HTMLSelectElement).value as RfqRepeat)">
              <option v-for="r in repeats" :key="r" :value="r">{{ $t(`procure.tpl.repeats.${r}`) }}</option>
            </select>
          </div>
          <div v-if="tpl.repeat !== 'none'">
            <label class="label" :for="`next-${tpl.id}`">{{ $t('procure.tpl.nextOn') }}</label>
            <input :id="`next-${tpl.id}`" :value="tpl.next_run_on" type="date" class="input w-auto" :min="today" :disabled="!canEdit || !!busy" @change="schedule(tpl, tpl.repeat, ($event.target as HTMLInputElement).value)">
          </div>
          <p v-if="tpl.repeat !== 'none' && tpl.next_run_on" class="flex items-center gap-1.5 text-slate-600">
            <CalendarClock class="size-4" aria-hidden="true" />{{ $t('procure.tpl.nextDraft', { date: formatDay(tpl.next_run_on, locale) }) }}
          </p>
          <p v-if="tpl.last_rfq" class="ms-auto text-slate-500">
            {{ $t('procure.tpl.last') }}
            <NuxtLink :to="`/garage/rfqs/${tpl.last_rfq.id}`" class="font-medium text-brand-700 hover:underline">{{ tpl.last_rfq.reference ?? $t('rfq.statuses.draft') }}</NuxtLink>
            · {{ $t(`rfq.statuses.${tpl.last_rfq.status}`) }}
          </p>
        </div>
      </li>
    </ul>
    <p class="text-xs text-slate-500">{{ $t('procure.tpl.never') }}</p>
  </div>
</template>
