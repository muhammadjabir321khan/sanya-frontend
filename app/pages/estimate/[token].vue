<script setup lang="ts">
import { Car, Check, Loader2, Phone, ShieldCheck, Wrench, X } from 'lucide-vue-next'
import type { PublicEstimate } from '~/types/api'

/*
 * The car owner's page, opened from the garage's link (no account). The owner sees the garage's
 * prices, can leave out optional items, and approves with their name or declines with a note.
 */
definePageMeta({ layout: false })
const { t, locale, setLocale } = useI18n()
const api = useApi()
const route = useRoute()
const token = String(route.params.token)

const { data: estimate, error } = await useAsyncData(`public-estimate-${token}`, async () => (await api<PublicEstimate>(`/public/estimates/${token}`, { company: false })).data)
if (error.value) throw createError({ statusCode: 404, statusMessage: t('estimate.public.notFound'), fatal: true })
useSeoMeta({ title: () => `${t('estimate.public.title')} · ${estimate.value?.garage.name ?? ''}`, robots: 'noindex, nofollow' })

const money = (v: string | number | null) => (v === null ? '—' : formatMoney(v, locale.value))
const chosen = ref<number[]>(estimate.value?.items.filter((i) => i.optional).map((i) => i.id) ?? [])
const open = computed(() => estimate.value?.status === 'sent')
const totals = computed(() => {
  const e = estimate.value
  if (!e) return null
  if (e.status === 'approved' && e.approved_total !== null) {
    const net = e.items.filter((i) => i.approved).reduce((s, i) => s + Number(i.line_total), 0)
    return { net, vat: Number(e.approved_total) - net, total: Number(e.approved_total) }
  }
  if (!open.value) return { net: Number(e.parts_total) + Number(e.labour_total), vat: Number(e.vat_total), total: Number(e.total) }
  const net = e.items.filter((i) => !i.optional || chosen.value.includes(i.id)).reduce((s, i) => s + Number(i.line_total), 0)
  const vat = Math.round(net * Number(e.vat_rate)) / 100
  return { net, vat, total: net + vat }
})

const name = ref('')
const note = ref('')
const declining = ref(false)
const busy = ref<'approve' | 'decline' | null>(null)
const failure = ref('')
async function answer(kind: 'approve' | 'decline') {
  busy.value = kind
  failure.value = ''
  try {
    const body = kind === 'approve' ? { name: name.value, optional_item_ids: chosen.value } : { note: note.value || null }
    estimate.value = (await api<PublicEstimate>(`/public/estimates/${token}/${kind}`, { method: 'POST', company: false, body })).data
  } catch (e) {
    failure.value = toApiError(e).message
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#f6f7f9] pb-16 text-slate-900">
    <header class="border-b border-slate-200/70 bg-white">
      <div class="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
        <div class="min-w-0 flex-1">
          <p class="truncate text-lg font-semibold">{{ estimate?.garage.name }}</p>
          <p class="text-xs text-slate-500">{{ $t('estimate.public.title') }} · <span dir="ltr">{{ estimate?.number }}</span></p>
        </div>
        <a v-if="estimate?.garage.phone" :href="`tel:${estimate.garage.phone}`" class="btn-secondary" dir="ltr"><Phone class="size-4" />{{ estimate.garage.phone }}</a>
        <button type="button" class="btn-ghost text-sm" @click="setLocale(locale === 'ar' ? 'en' : 'ar')">{{ locale === 'ar' ? 'English' : 'العربية' }}</button>
      </div>
    </header>

    <main v-if="estimate && totals" class="mx-auto max-w-3xl space-y-4 px-4 pt-6">
      <section class="rounded-2xl border border-slate-200/70 bg-white p-5">
        <p class="text-sm text-slate-500">{{ $t('estimate.public.hello', { name: estimate.customer_name }) }}</p>
        <p class="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold">
          <Car class="size-5 text-slate-400" aria-hidden="true" />{{ estimate.vehicle_label || $t('estimate.public.yourCar') }}
          <span v-if="estimate.plate" class="rounded-md border border-slate-200 px-2 py-0.5 text-sm font-medium" dir="ltr">{{ estimate.plate }}</span>
        </p>
        <p v-if="estimate.odometer_km" class="mt-1 text-sm text-slate-500" dir="ltr">{{ estimate.odometer_km.toLocaleString() }} km</p>
        <p v-if="estimate.notes" class="mt-3 rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700">{{ estimate.notes }}</p>
      </section>

      <section class="overflow-hidden rounded-2xl border border-slate-200/70 bg-white">
        <ul class="divide-y divide-slate-100">
          <li v-for="i in estimate.items" :key="i.id" class="flex items-start gap-3 px-5 py-4" :class="i.approved === false ? 'opacity-50' : ''">
            <input
              v-if="open && i.optional" :id="`opt-${i.id}`" v-model="chosen" :value="i.id" type="checkbox"
              class="mt-1 size-4 shrink-0 accent-ink" :aria-label="i.name"
            >
            <span v-else class="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full" :class="i.kind === 'labour' ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-500'">
              <Wrench v-if="i.kind === 'labour'" class="size-3" aria-hidden="true" /><span v-else class="size-1.5 rounded-full bg-current" />
            </span>
            <label :for="open && i.optional ? `opt-${i.id}` : undefined" class="min-w-0 flex-1">
              <span class="block font-medium">{{ i.name }}</span>
              <span class="block text-xs text-slate-500">
                {{ $t(`estimate.kind.${i.kind}`) }} · <span dir="ltr">{{ Number(i.quantity) }} × {{ money(i.unit_price) }}</span>
                <template v-if="i.optional"> · {{ $t('estimate.public.optional') }}</template>
              </span>
            </label>
            <span class="font-medium tabular-nums" dir="ltr">{{ money(i.line_total) }}</span>
          </li>
        </ul>
        <dl class="space-y-1.5 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-sm">
          <div class="flex justify-between"><dt class="text-slate-500">{{ $t('estimate.public.beforeVat') }}</dt><dd class="tabular-nums" dir="ltr">{{ money(totals.net) }}</dd></div>
          <div class="flex justify-between"><dt class="text-slate-500">{{ $t('estimate.vat', { rate: Number(estimate.vat_rate) }) }}</dt><dd class="tabular-nums" dir="ltr">{{ money(totals.vat) }}</dd></div>
          <div class="flex justify-between pt-1 text-lg font-semibold"><dt>{{ $t('estimate.total') }}</dt><dd class="tabular-nums" dir="ltr">{{ money(totals.total) }}</dd></div>
        </dl>
      </section>

      <p v-if="failure" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ failure }}</p>

      <!-- Answer -->
      <section v-if="open" class="rounded-2xl border border-slate-200/70 bg-white p-5">
        <template v-if="!declining">
          <label for="approver" class="label">{{ $t('estimate.public.yourName') }}</label>
          <input id="approver" v-model="name" class="input" maxlength="100" autocomplete="name">
          <p class="mt-2 text-xs text-slate-500">{{ $t('estimate.public.approveNote', { garage: estimate.garage.name }) }}</p>
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="btn-primary" :disabled="!!busy || name.trim().length < 2" @click="answer('approve')">
              <Loader2 v-if="busy === 'approve'" class="size-4 animate-spin" /><Check v-else class="size-4" />{{ $t('estimate.public.approve', { total: money(totals.total) }) }}
            </button>
            <button type="button" class="btn-ghost" @click="declining = true">{{ $t('estimate.public.decline') }}</button>
          </div>
        </template>
        <template v-else>
          <label for="note" class="label">{{ $t('estimate.public.declineNote') }}</label>
          <textarea id="note" v-model="note" class="input min-h-20" maxlength="500" />
          <div class="mt-4 flex flex-wrap gap-2">
            <button type="button" class="btn-secondary" :disabled="!!busy" @click="answer('decline')"><X class="size-4" />{{ $t('estimate.public.confirmDecline') }}</button>
            <button type="button" class="btn-ghost" @click="declining = false">{{ $t('common.cancel') }}</button>
          </div>
        </template>
      </section>
      <section v-else class="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-5">
        <span class="grid size-10 shrink-0 place-items-center rounded-full" :class="estimate.status === 'approved' ? 'bg-success-soft text-success' : 'bg-slate-100 text-slate-500'">
          <Check v-if="estimate.status === 'approved'" class="size-5" /><X v-else class="size-5" />
        </span>
        <p class="text-sm">{{ $t(`estimate.public.done.${estimate.status}`, { name: estimate.responded_by ?? '', garage: estimate.garage.name }) }}</p>
      </section>

      <p class="flex items-start gap-2 px-1 text-xs text-slate-500">
        <ShieldCheck class="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {{ $t('estimate.public.footer', { garage: estimate.garage.name }) }}
      </p>
    </main>
  </div>
</template>
