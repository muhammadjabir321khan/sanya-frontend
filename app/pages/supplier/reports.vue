<script setup lang="ts">
import type { CategoryRef, Scorecard, SupplierReportData } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.reports'), robots: 'noindex' })
const auth = useAuthStore()

const { period, data, pending, error, csvBusy, downloadCsv } = useReport<SupplierReportData>('supplier')
// The scorecard is on every plan (it is also public on the supplier page).
const api = useApi()
const { data: scorecard } = await useAsyncData('own-scorecard', async () => (auth.can('reports.view') ? (await api<Scorecard>('/reports/scorecard')).data : null))
const report = computed(() => data.value?.report ?? null)
const advanced = computed(() => !!data.value?.meta.advanced)
const totals = computed(() => report.value?.totals)

const money = (n: number | null | undefined) => (n == null ? '—' : formatMoney(n, locale.value))
const num = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE'))
const pct = (n: number | null | undefined) => (n == null ? '—' : `${n}%`)
const minutes = (n: number | null | undefined) => (n == null ? '—' : n < 60 ? t('reports.minutes', { n: Math.round(n) }) : t('reports.hours', { n: (n / 60).toFixed(1) }))
const catName = (c: CategoryRef | null) => (c ? (locale.value === 'ar' && c.name_ar) || c.name : t('reports.uncategorised'))
const moneyAxis = (n: number) => formatMoney(n, locale.value)

const buckets = computed(() => {
  const r = report.value?.advanced?.response_times
  if (!r) return []
  const total = Object.values(r).reduce((a, b) => a + b, 0) || 1
  return (['under_15m', '15m_1h', '1h_4h', 'over_4h'] as const).map((k) => ({ key: k, n: r[k], share: Math.round((r[k] / total) * 100) }))
})
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="text-2xl font-semibold">{{ $t('nav.reports') }}</h1>
    </div>

    <SupplierScorecard v-if="scorecard" :card="scorecard" own />

    <p v-if="!auth.can('reports.view')" class="card text-sm text-slate-600">{{ $t('reports.noAccess') }}</p>

    <!-- Plan without basic analytics: what the report offers and where to upgrade -->
    <div v-else-if="error?.status === 402" class="card space-y-2">
      <p class="font-medium">{{ $t('reports.upgradeTitle') }}</p>
      <p class="text-sm text-slate-600">{{ $t('reports.upgradeText') }}</p>
      <NuxtLink v-if="auth.can('billing.manage')" to="/supplier/billing" class="btn-primary inline-flex">{{ $t('billing.seePlans') }}</NuxtLink>
      <p v-else class="text-sm text-slate-500">{{ $t('billing.askOwner') }}</p>
    </div>

    <template v-else>
      <ReportPeriod v-model="period" :csv="advanced" :csv-busy="csvBusy" @csv="downloadCsv" />
      <p v-if="error" class="field-error">{{ error.message }}</p>

      <div v-if="report && totals" class="space-y-6" :class="{ 'opacity-60': pending }" :aria-busy="pending">
        <section class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile :label="$t('reports.s.sales')" :value="money(totals.sales)" :hint="$t('reports.s.salesHint', { n: totals.orders_delivered })" />
          <StatTile :label="$t('reports.s.averageOrder')" :value="money(totals.average_order)" />
          <StatTile :label="$t('reports.s.responseRate')" :value="pct(totals.response_rate)" :hint="$t('reports.s.responseHint', { quoted: totals.rfqs_quoted, received: totals.rfqs_received })" />
          <StatTile :label="$t('reports.s.responseTime')" :value="minutes(totals.avg_response_minutes)" />
          <StatTile :label="$t('reports.s.conversion')" :value="pct(totals.conversion_rate)" :hint="$t('reports.s.conversionHint', { won: totals.quotations_accepted, sent: totals.quotations })" />
          <StatTile :label="$t('reports.s.acceptedValue')" :value="money(totals.accepted_value)" />
          <StatTile :label="$t('reports.s.orders')" :value="num(totals.orders)" :hint="$t('reports.s.ordersHint', { rfq: totals.orders_from_rfq, direct: totals.orders_direct, cancelled: totals.orders_cancelled })" />
          <StatTile :label="$t('reports.s.disputes')" :value="pct(totals.dispute_rate)" :hint="$t('reports.s.disputesHint', { n: totals.disputes, refunds: money(totals.refunds) })" />
        </section>

        <section class="grid gap-4 md:grid-cols-2">
          <MonthlyChart :title="$t('reports.c.revenue')" :series="report.monthly.revenue" :format="moneyAxis" />
          <MonthlyChart :title="$t('reports.c.orders')" :series="report.monthly.orders" />
          <MonthlyChart :title="$t('reports.c.quotations')" :series="report.monthly.quotations" />
          <MonthlyChart :title="$t('reports.c.accepted')" :series="report.monthly.accepted" />
        </section>

        <template v-if="report.advanced">
          <section class="grid gap-4 md:grid-cols-2">
            <div class="card">
              <h2 class="mb-2 text-sm font-medium">{{ $t('reports.requestedCategories') }}</h2>
              <table class="dt dt-compact">
                <thead><tr><th class="text-start">{{ $t('reports.category') }}</th><th class="text-end">{{ $t('reports.requests') }}</th><th class="text-end">{{ $t('reports.quoted') }}</th></tr></thead>
                <tbody>
                  <tr v-for="(r, i) in report.advanced.requested_categories" :key="i">
                    <td>{{ catName(r.category) }}</td><td class="text-end tabular-nums">{{ r.requests }}</td><td class="text-end tabular-nums">{{ r.quoted }}</td>
                  </tr>
                  <tr v-if="!report.advanced.requested_categories.length"><td colspan="3" class="text-slate-500">{{ $t('reports.none') }}</td></tr>
                </tbody>
              </table>
            </div>
            <div class="card">
              <h2 class="mb-2 text-sm font-medium">{{ $t('reports.requestedParts') }}</h2>
              <table class="dt dt-compact">
                <thead><tr><th class="text-start">{{ $t('reports.part') }}</th><th class="text-end">{{ $t('reports.requests') }}</th></tr></thead>
                <tbody>
                  <tr v-for="(r, i) in report.advanced.requested_parts" :key="i">
                    <td>{{ r.name }}</td><td class="text-end tabular-nums">{{ r.requests }}</td>
                  </tr>
                  <tr v-if="!report.advanced.requested_parts.length"><td colspan="2" class="text-slate-500">{{ $t('reports.none') }}</td></tr>
                </tbody>
              </table>
            </div>
            <div class="card">
              <h2 class="mb-2 text-sm font-medium">{{ $t('reports.bestSellers') }}</h2>
              <table class="dt dt-compact">
                <thead><tr><th class="text-start">{{ $t('reports.part') }}</th><th class="text-end">{{ $t('reports.qty') }}</th><th class="text-end">{{ $t('reports.revenue') }}</th></tr></thead>
                <tbody>
                  <tr v-for="(r, i) in report.advanced.top_sold" :key="i">
                    <td>{{ r.name }} <span v-if="r.part_number" class="font-mono text-xs text-slate-500" dir="ltr">{{ r.part_number }}</span></td>
                    <td class="text-end tabular-nums">{{ r.quantity }}</td><td class="text-end tabular-nums" dir="ltr">{{ money(r.revenue) }}</td>
                  </tr>
                  <tr v-if="!report.advanced.top_sold.length"><td colspan="3" class="text-slate-500">{{ $t('reports.none') }}</td></tr>
                </tbody>
              </table>
            </div>
            <div class="card">
              <h2 class="mb-2 text-sm font-medium">{{ $t('reports.responseTimes') }}</h2>
              <ul class="space-y-2 text-sm">
                <li v-for="b in buckets" :key="b.key">
                  <div class="flex justify-between"><span>{{ $t(`reports.buckets.${b.key}`) }}</span><span class="tabular-nums">{{ b.n }} · {{ b.share }}%</span></div>
                  <div class="mt-1 h-2 rounded-full bg-slate-100"><div class="h-2 rounded-full bg-[#257de0]" :style="{ width: `${b.share}%` }" /></div>
                </li>
              </ul>
            </div>
          </section>
        </template>
        <div v-else class="card flex flex-wrap items-center gap-3 border-dashed">
          <div class="min-w-0 flex-1">
            <p class="font-medium">{{ $t('reports.advancedTitle') }}</p>
            <p class="text-sm text-slate-600">{{ $t('reports.advancedText') }}</p>
          </div>
          <NuxtLink v-if="auth.can('billing.manage')" to="/supplier/billing" class="btn-ghost">{{ $t('billing.seePlans') }}</NuxtLink>
        </div>
      </div>
      <p v-else-if="pending" class="text-sm text-slate-500">{{ $t('common.loading') }}</p>
    </template>
  </div>
</template>
