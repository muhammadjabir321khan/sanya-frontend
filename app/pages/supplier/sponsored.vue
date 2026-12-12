<script setup lang="ts">
import type { SponsorableListing, SponsoredPlacement, SponsoredQuote } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

// Sponsored listings (roadmap A13): book whole weeks at the top of matching searches. Billed on the
// platform invoice; the listing shows, labelled "Sponsored", once the invoice is paid.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('sponsored.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const { download, busy: downloading } = useInvoice()
const companyKey = computed(() => auth.company?.id)

const search = ref('')
const term = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (term.value = v.trim()), 300)
})
const { data: listings } = await useAsyncData(
  () => `sponsor-listings-${companyKey.value}`,
  async () => (await api<SponsorableListing[]>('/sponsored/listings', { query: { q: term.value || undefined } })).data,
  { default: () => [] as SponsorableListing[], watch: [companyKey, term] },
)
const { data: placements, refresh } = await useAsyncData(
  () => `sponsor-placements-${companyKey.value}`,
  async () => (await api<SponsoredPlacement[]>('/sponsored/placements')).data,
  { default: () => [] as SponsoredPlacement[], watch: [companyKey] },
)

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' })
const form = reactive({ listing: '', starts_on: today(), weeks: 1 })
const chosen = computed(() => listings.value.find((l) => l.id === form.listing) ?? null)

const quote = ref<SponsoredQuote | null>(null)
const error = ref<ApiError | null>(null)
const message = ref('')
const busy = ref(false)

watch(() => [form.listing, form.starts_on, form.weeks], async () => {
  quote.value = null
  error.value = null
  if (!form.listing || !chosen.value?.price_weekly || !form.starts_on) return
  try {
    quote.value = (await api<SponsoredQuote>('/sponsored/quote', { query: { ...form } })).data
  } catch (e) {
    error.value = e as ApiError
  }
})

async function book() {
  if (!quote.value?.available || !confirm(t('sponsored.confirm', { total: money(quote.value.total) }))) return
  busy.value = true
  error.value = null
  try {
    message.value = (await api('/sponsored/placements', { method: 'POST', body: form })).message
    form.listing = ''
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

async function cancel(p: SponsoredPlacement) {
  if (!confirm(t('sponsored.confirmCancel'))) return
  error.value = null
  try {
    message.value = (await api(`/sponsored/placements/${p.id}/cancel`, { method: 'POST' })).message
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  }
}

const useNextFree = () => {
  if (quote.value?.next_free) form.starts_on = quote.value.next_free
}

const day = (d: string | null) => formatDay(d, locale.value)
const money = (v: string | number) => formatMoney(v, locale.value)
const maxDate = computed(() => {
  const d = new Date(`${today()}T00:00:00`)
  d.setDate(d.getDate() + 60)
  return d.toLocaleDateString('en-CA')
})
const statusOf = (p: SponsoredPlacement) => (p.live ? 'live' : p.status === 'paid' && p.ends_on < today() ? 'ended' : p.status === 'paid' ? 'scheduled' : p.status)
const statusClass: Record<string, string> = {
  live: 'bg-success-soft text-success', scheduled: 'bg-info-soft text-info', pending_payment: 'bg-warning-soft text-warning',
  ended: 'bg-slate-200 text-slate-600', cancelled: 'bg-slate-200 text-slate-600',
}
const ctr = (p: SponsoredPlacement) => (p.impressions ? `${((p.clicks / p.impressions) * 100).toFixed(1)}%` : '—')
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('sponsored.title') }}</h1>
      <p class="mt-1 max-w-3xl text-sm text-slate-600">{{ $t('sponsored.intro') }}</p>
    </div>

    <p v-if="message" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ message }}</p>
    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.first(Object.keys(error.errors)[0] ?? '') ?? error.message }}</p>

    <section class="card space-y-4">
      <h2 class="text-lg font-semibold">{{ $t('sponsored.book') }}</h2>
      <div class="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <div class="space-y-2">
          <label class="label" for="sp-search">{{ $t('sponsored.listing') }}</label>
          <input id="sp-search" v-model="search" type="search" class="input" :placeholder="$t('sponsored.searchListings')">
          <select v-model="form.listing" class="input" :aria-label="$t('sponsored.listing')" data-testid="sponsor-listing">
            <option value="" disabled>{{ $t('sponsored.chooseListing') }}</option>
            <option v-for="l in listings" :key="l.id" :value="l.id" :disabled="!l.price_weekly">
              {{ l.title }}{{ l.category ? ` · ${l.category}` : '' }} — {{ l.price_weekly ? $t('sponsored.perWeek', { price: money(l.price_weekly) }) : $t('sponsored.notOffered') }}
            </option>
          </select>
          <p v-if="!listings.length" class="text-sm text-slate-500">{{ $t('sponsored.noListings') }}</p>
        </div>
        <div class="space-y-2">
          <label class="label" for="sp-start">{{ $t('sponsored.startsOn') }}</label>
          <input id="sp-start" v-model="form.starts_on" type="date" class="input" :min="today()" :max="maxDate">
        </div>
        <div class="space-y-2">
          <label class="label" for="sp-weeks">{{ $t('sponsored.weeks') }}</label>
          <select id="sp-weeks" v-model.number="form.weeks" class="input">
            <option v-for="w in 8" :key="w" :value="w">{{ $t('sponsored.weekCount', w) }}</option>
          </select>
        </div>
      </div>

      <div v-if="quote" class="rounded-lg border border-slate-200 p-4 text-sm" data-testid="sponsor-quote">
        <p>{{ $t('sponsored.runs', { from: day(quote.starts_on), to: day(quote.ends_on) }) }}</p>
        <p class="mt-1 tabular-nums">
          {{ $t('sponsored.priceLine', { weeks: quote.weeks, price: money(quote.price_weekly), subtotal: money(quote.subtotal) }) }}
          <span v-if="quote.vat"> · {{ $t('sponsored.vat', { vat: money(quote.vat) }) }}</span>
          · <strong>{{ $t('sponsored.total', { total: money(quote.total) }) }}</strong>
        </p>
        <p v-if="!quote.available" class="mt-2 text-danger">
          {{ quote.reason === 'listing_booked' ? $t('sponsored.listingBooked') : $t('sponsored.full', { slots: quote.slots }) }}
          <button v-if="quote.next_free" type="button" class="ms-1 text-brand-600 underline" @click="useNextFree">{{ $t('sponsored.useNextFree', { date: day(quote.next_free) }) }}</button>
        </p>
        <p v-else class="mt-2 text-slate-600">{{ $t('sponsored.payFirst') }}</p>
      </div>

      <button type="button" class="btn-primary" :disabled="busy || !quote?.available" @click="book">{{ $t('sponsored.bookButton') }}</button>
    </section>

    <section class="card space-y-3">
      <h2 class="text-lg font-semibold">{{ $t('sponsored.bookings') }}</h2>
      <p v-if="!placements.length" class="text-sm text-slate-500">{{ $t('common.none') }}</p>
      <div v-else class="overflow-x-auto">
        <table class="dt dt-compact">
          <thead>
            <tr>
              <th class="text-start">{{ $t('sponsored.listing') }}</th>
              <th class="text-start">{{ $t('sponsored.dates') }}</th>
              <th class="text-end">{{ $t('sponsored.shown') }}</th>
              <th class="text-end">{{ $t('sponsored.clicks') }}</th>
              <th class="text-start">{{ $t('sponsored.invoice') }}</th>
              <th class="text-start">{{ $t('sponsored.status') }}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in placements" :key="p.id">
              <td>
                <NuxtLink v-if="p.listing" :to="`/supplier/inventory/${p.listing.id}`" class="font-medium hover:underline">{{ p.listing.title }}</NuxtLink>
                <p class="text-xs text-slate-500">{{ p.category }}</p>
              </td>
              <td class="whitespace-nowrap">{{ day(p.starts_on) }} – {{ day(p.ends_on) }}</td>
              <td class="text-end tabular-nums">{{ p.impressions }}</td>
              <td class="text-end tabular-nums">{{ p.clicks }} <span class="text-xs text-slate-500">({{ ctr(p) }})</span></td>
              <td>
                <button v-if="p.invoice" type="button" class="font-mono text-brand-600 hover:underline" dir="ltr" :disabled="downloading" @click="download(`/billing/invoices/${p.invoice.id}/pdf`, p.invoice.number)">{{ p.invoice.number }}</button>
                <p v-if="p.invoice?.status === 'open'" class="text-xs text-slate-500">{{ $t('sponsored.dueBy', { date: day(p.invoice.due_at) }) }}</p>
              </td>
              <td>
                <span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass[statusOf(p)]">{{ $t(`sponsored.state.${statusOf(p)}`) }}</span>
                <p v-if="p.cancel_reason" class="mt-1 text-xs text-slate-500">{{ p.cancel_reason }}</p>
              </td>
              <td class="text-end">
                <button v-if="p.status === 'pending_payment'" type="button" class="text-sm text-danger hover:underline" @click="cancel(p)">{{ $t('sponsored.cancel') }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
