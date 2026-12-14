<script setup lang="ts">
import type { SupplierCardState } from '~/types/api'
import { ApiError } from '~/utils/api-error'

// Card payments through Stripe Connect. The supplier links its own Stripe account; card orders are
// the supplier's own sales, paid straight into that account. The platform's card fee is taken by
// Stripe from each charge.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('card.settingsTitle'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const companyKey = computed(() => auth.company?.id)
const money = (v: number | string) => formatMoney(v, locale.value)

const { data: state, refresh } = await useAsyncData(
  () => `card-state-${companyKey.value}`,
  async () => (await api<SupplierCardState>('/supplier/card-payments')).data,
  { watch: [companyKey] },
)
const busy = ref(false)
const error = ref('')
const message = ref('')

async function run(fn: () => Promise<void>) {
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await fn()
  } catch (e) {
    error.value = e instanceof ApiError ? (e.first('card') ?? e.first(Object.keys(e.errors ?? {})[0] ?? '') ?? e.message) : String(e)
  } finally {
    busy.value = false
  }
}

const connect = () => run(async () => {
  const res = await api<{ url: string }>('/supplier/card-payments/connect', { method: 'POST' })
  await navigateTo(res.data.url, { external: true })
})
const setAccepting = (accepts: boolean) => run(async () => {
  const res = await api<SupplierCardState>('/supplier/card-payments/accepting', { method: 'PUT', body: { accepts_cards: accepts } })
  state.value = res.data
  message.value = res.message ?? ''
})

// Back from Stripe onboarding: read the account's status.
onMounted(async () => {
  if (!route.query.stripe) return
  router.replace({ query: { ...route.query, stripe: undefined } })
  await run(async () => {
    state.value = (await api<SupplierCardState>('/supplier/card-payments/refresh', { method: 'POST' })).data
  })
})

const stateClass: Record<string, string> = {
  connected: 'bg-success-soft text-success',
  pending: 'bg-warning-soft text-warning',
  restricted: 'bg-danger-soft text-danger',
  paused: 'bg-slate-200 text-slate-600',
}
</script>

<template>
  <div v-if="state" class="mx-auto max-w-4xl space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('card.settingsTitle') }}</h1>
      <p class="mt-1 max-w-3xl text-sm text-slate-600">{{ $t('card.settingsIntro') }}</p>
    </div>

    <p v-if="message" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ message }}</p>
    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error }}</p>

    <p v-if="!state.available" class="card text-sm text-slate-600">{{ $t('card.notAvailable') }}</p>

    <section v-else class="card space-y-4">
      <div class="flex flex-wrap items-center gap-3">
        <h2 class="flex-1 text-lg font-semibold">{{ $t('card.stripeAccount') }}</h2>
        <span v-if="state.account" class="rounded-full px-3 py-1 text-sm" :class="stateClass[state.account.state]" data-testid="stripe-state">
          {{ $t(`card.state.${state.account.state}`) }}
        </span>
      </div>

      <template v-if="!state.account || state.account.state === 'pending'">
        <p class="text-sm text-slate-600">{{ state.account ? $t('card.finishHelp') : $t('card.connectHelp') }}</p>
        <button type="button" class="btn-primary" :disabled="busy" @click="connect">{{ state.account ? $t('card.finish') : $t('card.connect') }}</button>
      </template>
      <template v-else-if="state.account.state === 'restricted'">
        <p class="text-sm text-slate-600">{{ $t('card.restrictedHelp') }}</p>
        <button type="button" class="btn-primary" :disabled="busy" @click="connect">{{ $t('card.finish') }}</button>
      </template>
      <template v-else>
        <p class="text-sm text-slate-600">{{ state.account.state === 'paused' ? $t('card.pausedHelp') : $t('card.connectedHelp') }}</p>
        <p v-if="!state.account.payouts_enabled" class="text-sm text-warning">{{ $t('card.payoutsPending') }}</p>
        <button v-if="state.account.accepts_cards" type="button" class="btn-ghost" :disabled="busy" @click="setAccepting(false)">{{ $t('card.pause') }}</button>
        <button v-else type="button" class="btn-primary" :disabled="busy" @click="setAccepting(true)">{{ $t('card.resume') }}</button>
      </template>

      <ul class="list-disc space-y-1 ps-5 text-sm text-slate-600">
        <li>{{ $t('card.how1') }}</li>
        <li>{{ $t('card.how2') }}</li>
        <li>{{ $t('card.how3', { pct: state.fee_percent, vat: state.vat_rate }) }}</li>
      </ul>
    </section>

    <section v-if="state.account" class="card space-y-3">
      <div class="flex flex-wrap items-baseline gap-4">
        <h2 class="flex-1 text-lg font-semibold">{{ $t('card.recent') }}</h2>
        <p class="text-sm text-slate-600">{{ $t('card.totals', { amount: money(state.totals_30d.captured), fees: money(state.totals_30d.fees) }) }}</p>
      </div>
      <p v-if="!state.payments.length" class="text-sm text-slate-500">{{ $t('card.noPayments') }}</p>
      <ul v-else class="divide-y divide-slate-100 text-sm">
        <li v-for="p in state.payments" :key="p.id" class="flex flex-wrap items-center gap-3 py-2">
          <NuxtLink :to="`/supplier/orders/${p.order.id}`" class="font-mono text-brand-700 hover:underline" dir="ltr">{{ p.order.number }}</NuxtLink>
          <span class="text-slate-500">{{ p.at ? formatDate(p.at, locale) : '' }}</span>
          <span class="flex-1">{{ $t(`card.status.${p.status}`) }}<template v-if="Number(p.amount_refunded) > 0"> · {{ $t('card.refunded', { amount: money(p.amount_refunded) }) }}</template></span>
          <span class="tabular-nums" dir="ltr">{{ money(p.amount) }}</span>
          <span class="text-xs text-slate-500 tabular-nums">{{ $t('card.feeShort', { amount: money(p.fee_total) }) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
