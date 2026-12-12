<script setup lang="ts">
import type { BillingCycle, BillingState, CommissionMonth, CommissionStatement, Plan, PlanLimitKey, SubscriptionInvoice } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('billing.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const { download, busy: downloading } = useInvoice()
const companyKey = computed(() => auth.company?.id)

const { data: state, refresh: refreshState } = await useAsyncData(
  () => `billing-${companyKey.value}`,
  async () => (await api<BillingState>('/subscriptions/current')).data,
  { watch: [companyKey] },
)
const { data: plans } = await useAsyncData('plans', async () => (await api<Plan[]>('/subscription-plans', { company: false })).data, { default: () => [] as Plan[] })
const { data: invoices, refresh: refreshInvoices } = await useAsyncData(
  () => `billing-invoices-${companyKey.value}`,
  async () => (await api<SubscriptionInvoice[]>('/billing/invoices')).data,
  { default: () => [] as SubscriptionInvoice[], watch: [companyKey] },
)

const month = ref(new Date().toISOString().slice(0, 7))
const { data: commission } = await useAsyncData(
  () => `billing-commission-${companyKey.value}-${month.value}`,
  async () => (await api<CommissionMonth>('/billing/commissions', { query: { month: month.value } })).data,
  { watch: [companyKey, month] },
)
const { data: statements } = await useAsyncData(
  () => `billing-statements-${companyKey.value}`,
  async () => (await api<CommissionStatement[]>('/billing/statements')).data,
  { default: () => [] as CommissionStatement[], watch: [companyKey] },
)

const cycle = ref<BillingCycle>('monthly')
watchEffect(() => {
  if (state.value?.subscription) cycle.value = state.value.subscription.cycle
})

const busyKey = ref<string | null>(null)
const message = ref('')
const error = ref<ApiError | null>(null)
const limitKeys: PlanLimitKey[] = ['quotes_per_month', 'listings', 'members', 'branches']

const sub = computed(() => state.value?.subscription ?? null)
// The current plan is highlighted only in its own billing cycle (switching cycle is a change).
const currentKey = computed(() => (!sub.value || sub.value.cycle === cycle.value ? state.value?.plan.key ?? null : null))

async function run(key: string, fn: () => Promise<{ message: string }>) {
  busyKey.value = key
  error.value = null
  message.value = ''
  try {
    message.value = (await fn()).message
    await Promise.all([refreshState(), refreshInvoices()])
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busyKey.value = null
  }
}

function choose(p: Plan) {
  if (p.is_custom) {
    message.value = t('billing.customHelp')
    return
  }
  if (!sub.value && p.is_free) return
  if (p.key === state.value?.plan.key && sub.value?.cycle === cycle.value && !sub.value.scheduled_plan && !sub.value.cancel_at_period_end) return
  if (!confirm(t('billing.confirmChoose', { plan: p.name }))) return
  return run(p.key, () => api('/subscriptions', { method: 'POST', body: { plan: p.key, cycle: cycle.value } }))
}

const cancel = () => confirm(t('billing.confirmCancel')) && run('cancel', () => api('/subscriptions/cancel', { method: 'POST' }))
const resume = () => run('resume', () => api('/subscriptions/resume', { method: 'POST' }))

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium' }) : '—')
const money = (v: string | number) => formatMoney(v, locale.value)
const pct = (u: { used: number; limit: number | null }) => (u.limit ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 0)

const statusClass: Record<string, string> = {
  trialing: 'bg-info-soft text-info', active: 'bg-success-soft text-success', past_due: 'bg-danger-soft text-danger',
  open: 'bg-warning-soft text-warning', paid: 'bg-success-soft text-success', void: 'bg-slate-200 text-slate-600', issued: 'bg-warning-soft text-warning',
}
</script>

<template>
  <div v-if="state" class="mx-auto max-w-6xl space-y-6">
    <h1 class="text-2xl font-semibold">{{ $t('billing.title') }}</h1>

    <p v-if="message" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ message }}</p>
    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.first(Object.keys(error.errors)[0] ?? '') ?? error.message }}</p>

    <!-- Current plan -->
    <section class="card space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p class="text-sm text-slate-500">{{ $t('billing.yourPlan') }}</p>
          <p class="text-xl font-semibold">
            {{ state.plan.name }}
            <span v-if="sub" class="ms-2 rounded-full px-2 py-0.5 align-middle text-xs" :class="statusClass[sub.status]">{{ $t(`billing.status.${sub.status}`) }}</span>
          </p>
          <p v-if="sub?.status === 'trialing'" class="text-sm text-slate-600">{{ $t('billing.trialEnds', { date: date(sub.trial_ends_at) }) }}</p>
          <p v-else-if="sub?.cancel_at_period_end" class="text-sm text-danger">{{ $t('billing.endsOn', { date: date(sub.current_period_end) }) }}</p>
          <p v-else-if="sub?.scheduled_plan" class="text-sm text-slate-600">{{ $t('billing.changesOn', { plan: sub.scheduled_plan.name, date: date(sub.current_period_end) }) }}</p>
          <p v-else-if="sub" class="text-sm text-slate-600">{{ $t('billing.renewsOn', { date: date(sub.current_period_end), price: money(sub.price), cycle: $t(`billing.per.${sub.cycle}`) }) }}</p>
          <p v-else class="text-sm text-slate-600">{{ $t('billing.freeHelp') }}</p>
        </div>
        <div class="flex gap-2">
          <button v-if="sub?.cancel_at_period_end" type="button" class="btn-primary" :disabled="busyKey === 'resume'" @click="resume">{{ $t('billing.resume') }}</button>
          <button v-else-if="sub || state.pending" type="button" class="btn-ghost text-danger" :disabled="busyKey === 'cancel'" @click="cancel">
            {{ state.pending && !sub ? $t('billing.withdraw') : $t('billing.cancel') }}
          </button>
        </div>
      </div>

      <div v-if="state.open_invoice" class="rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">
        <p class="font-medium">{{ $t('billing.openInvoice', { number: state.open_invoice.number, total: money(state.open_invoice.total), date: date(state.open_invoice.due_at) }) }}</p>
        <p class="mt-1">{{ state.pending ? $t('billing.pendingHelp', { plan: state.pending.plan.name }) : $t('billing.payHelp') }}</p>
        <button type="button" class="mt-2 text-brand-700 underline" :disabled="downloading" @click="download(`/billing/invoices/${state.open_invoice.id}/pdf`, state.open_invoice.number)">
          {{ $t('billing.downloadInvoice') }}
        </button>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="k in limitKeys" :key="k">
          <div class="flex justify-between text-sm">
            <span class="text-slate-600">{{ $t(`billing.limit.${k}`) }}</span>
            <span class="font-medium" dir="ltr">{{ state.usage[k].used }} / {{ state.usage[k].limit ?? '∞' }}</span>
          </div>
          <div class="mt-1 h-2 rounded-full bg-slate-100">
            <div class="h-2 rounded-full" :class="pct(state.usage[k]) >= 90 ? 'bg-rose-500' : 'bg-brand-500'" :style="{ width: `${state.usage[k].limit ? pct(state.usage[k]) : 4}%` }" />
          </div>
        </div>
      </div>
    </section>

    <!-- Plans -->
    <section class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-lg font-semibold">{{ $t('billing.plans') }}</h2>
        <div class="inline-flex rounded-lg border border-slate-200 bg-surface p-1 text-sm">
          <button v-for="c in (['monthly', 'annual'] as const)" :key="c" type="button" class="rounded-md px-4 py-1.5"
            :class="cycle === c ? 'bg-brand-600 text-white' : 'text-slate-700'" @click="cycle = c">
            {{ $t(`billing.cycle.${c}`) }}
          </button>
        </div>
      </div>
      <PlanCards :plans="plans" :cycle="cycle" :current-key="currentKey" :trial-available="state.trial_available" :busy-key="busyKey" @choose="choose" />
      <p class="text-xs text-slate-500">{{ $t('billing.changeRules') }}</p>
    </section>

    <!-- Invoices -->
    <section class="card space-y-3">
      <h2 class="text-lg font-semibold">{{ $t('billing.invoices') }}</h2>
      <p v-if="!invoices.length" class="text-sm text-slate-500">{{ $t('common.none') }}</p>
      <div v-else class="overflow-x-auto">
        <table class="dt dt-compact">
          <thead>
            <tr><th class="text-start">{{ $t('billing.number') }}</th><th class="text-start">{{ $t('billing.description') }}</th><th class="text-start">{{ $t('billing.due') }}</th><th class="text-end">{{ $t('billing.total') }}</th><th /><th /></tr>
          </thead>
          <tbody>
            <tr v-for="i in invoices" :key="i.id">
              <td class="font-mono" dir="ltr">{{ i.number }}</td>
              <td>{{ i.description }}</td>
              <td>{{ date(i.due_at) }}</td>
              <td class="text-end" dir="ltr">{{ money(i.total) }}</td>
              <td><span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass[i.status]">{{ $t(`billing.invoiceStatus.${i.status}`) }}</span></td>
              <td class="text-end"><button type="button" class="text-brand-600 hover:underline" :disabled="downloading" @click="download(`/billing/invoices/${i.id}/pdf`, i.number)">PDF</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Commission -->
    <section class="card space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold">{{ $t('billing.commission') }}</h2>
          <p class="text-sm text-slate-600">{{ $t('billing.commissionHelp') }}</p>
        </div>
        <input v-model="month" type="month" class="input w-auto" :aria-label="$t('billing.month')">
      </div>
      <div v-if="commission" class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">{{ $t('billing.monthSales') }}</p><p class="font-semibold" dir="ltr">{{ money(commission.summary.month_sales) }}</p></div>
        <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">{{ $t('billing.monthCommission') }}</p><p class="font-semibold" dir="ltr">{{ money(commission.summary.month_total) }}</p></div>
        <div class="rounded-lg bg-slate-50 p-3"><p class="text-xs text-slate-500">{{ $t('billing.unbilled', { n: commission.summary.unbilled_count }) }}</p><p class="font-semibold" dir="ltr">{{ money(commission.summary.unbilled_total) }}</p></div>
      </div>
      <p v-if="commission && !commission.entries.length" class="text-sm text-slate-500">{{ $t('billing.noCommission') }}</p>
      <ul v-else-if="commission" class="divide-y text-sm">
        <li v-for="e in commission.entries" :key="e.id" class="py-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span>
              <NuxtLink v-if="e.order" :to="`/supplier/orders/${e.order.id}`" class="font-mono text-brand-700 hover:underline" dir="ltr">{{ e.order.number }}</NuxtLink>
              <span v-if="e.type === 'reversal'" class="ms-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs">{{ $t('billing.reversal') }}</span>
              <span class="ms-2 text-xs text-slate-500">{{ date(e.occurred_at) }}</span>
            </span>
            <span class="font-medium" dir="ltr">{{ money(e.amount) }}</span>
          </div>
          <p v-for="(l, k) in e.lines" :key="k" class="text-xs text-slate-500">
            {{ l.name }} · {{ money(l.base) }} × {{ l.rate }}% ({{ l.rule }})
          </p>
          <p v-if="Number(e.fixed_fee)" class="text-xs text-slate-500">{{ $t('billing.fixedFee') }}: {{ money(e.fixed_fee) }}</p>
          <p v-if="e.note" class="text-xs text-slate-500">{{ e.note }}</p>
        </li>
      </ul>
    </section>

    <!-- Statements -->
    <section class="card space-y-3">
      <h2 class="text-lg font-semibold">{{ $t('billing.statements') }}</h2>
      <p v-if="!statements.length" class="text-sm text-slate-500">{{ $t('common.none') }}</p>
      <ul v-else class="divide-y text-sm">
        <li v-for="s in statements" :key="s.id" class="flex flex-wrap items-center gap-3 py-2">
          <span class="font-mono" dir="ltr">{{ s.number }}</span>
          <span class="text-slate-600">{{ s.period }} · {{ $t('billing.orders', { n: s.orders_count }) }}</span>
          <span class="ms-auto font-medium" dir="ltr">{{ money(s.total) }}</span>
          <span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass[s.status]">{{ $t(`billing.statementStatus.${s.status}`) }}</span>
          <button type="button" class="text-brand-600 hover:underline" :disabled="downloading" @click="download(`/billing/statements/${s.id}/pdf`, s.number)">PDF</button>
        </li>
      </ul>
    </section>
  </div>
</template>
