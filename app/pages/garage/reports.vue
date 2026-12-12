<script setup lang="ts">
import type { CategoryRef, GarageReportData } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.purchaseReports'), robots: 'noindex' })
const auth = useAuthStore()

const { period, data, pending, error, csvBusy, downloadCsv } = useReport<GarageReportData>('garage')
const report = computed(() => data.value?.report ?? null)
const totals = computed(() => report.value?.totals)

const money = (n: number | null | undefined) => (n == null ? '—' : formatMoney(n, locale.value))
const pct = (n: number | null | undefined) => (n == null ? '—' : `${n}%`)
const minutes = (n: number | null | undefined) => (n == null ? '—' : n < 60 ? t('reports.minutes', { n: Math.round(n) }) : t('reports.hours', { n: (n / 60).toFixed(1) }))
const catName = (c: CategoryRef | null) => (c ? (locale.value === 'ar' && c.name_ar) || c.name : t('reports.uncategorised'))
const moneyAxis = (n: number) => formatMoney(n, locale.value)
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <h1 class="text-2xl font-semibold">{{ $t('nav.purchaseReports') }}</h1>

    <p v-if="!auth.can('reports.view')" class="card text-sm text-slate-600">{{ $t('reports.noAccess') }}</p>
    <template v-else>
      <ReportPeriod v-model="period" csv :csv-busy="csvBusy" @csv="downloadCsv" />
      <p v-if="error" class="field-error">{{ error.message }}</p>

      <div v-if="report && totals" class="space-y-6" :class="{ 'opacity-60': pending }" :aria-busy="pending">
        <section class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile :label="$t('reports.g.spend')" :value="money(totals.spend)" :hint="$t('reports.s.salesHint', { n: totals.orders_delivered })" />
          <StatTile :label="$t('reports.s.averageOrder')" :value="money(totals.average_order)" />
          <StatTile :label="$t('reports.g.rfqs')" :value="String(totals.rfqs)" :hint="$t('reports.g.answeredHint', { rate: pct(totals.answered_rate) })" />
          <StatTile :label="$t('reports.g.firstQuote')" :value="minutes(totals.avg_first_quote_minutes)" :hint="totals.quotes_per_rfq != null ? $t('reports.g.quotesPerRfq', { n: totals.quotes_per_rfq }) : undefined" />
        </section>

        <section class="grid gap-4 md:grid-cols-3">
          <MonthlyChart :title="$t('reports.c.spend')" :series="report.monthly.spend" :format="moneyAxis" />
          <MonthlyChart :title="$t('reports.c.orders')" :series="report.monthly.orders" />
          <MonthlyChart :title="$t('reports.c.rfqs')" :series="report.monthly.rfqs" />
        </section>

        <section class="card overflow-x-auto">
          <h2 class="mb-2 text-sm font-medium">{{ $t('reports.g.categories') }}</h2>
          <table class="dt dt-compact">
            <thead><tr><th class="text-start">{{ $t('reports.category') }}</th><th class="text-end">{{ $t('reports.qty') }}</th><th class="text-end">{{ $t('reports.g.orders') }}</th><th class="text-end">{{ $t('reports.g.spend') }}</th></tr></thead>
            <tbody>
              <tr v-for="(r, i) in report.categories" :key="i">
                <td>{{ catName(r.category) }}</td><td class="text-end tabular-nums">{{ r.quantity }}</td><td class="text-end tabular-nums">{{ r.orders }}</td><td class="text-end tabular-nums" dir="ltr">{{ money(r.spend) }}</td>
              </tr>
              <tr v-if="!report.categories.length"><td colspan="4" class="text-slate-500">{{ $t('reports.none') }}</td></tr>
            </tbody>
          </table>
        </section>

        <section class="card overflow-x-auto">
          <h2 class="mb-2 text-sm font-medium">{{ $t('reports.g.suppliers') }}</h2>
          <table class="dt dt-compact min-w-[720px]">
            <thead>
              <tr>
                <th class="text-start">{{ $t('reports.g.supplier') }}</th>
                <th class="text-end">{{ $t('reports.g.quotes') }}</th>
                <th class="text-end">{{ $t('reports.g.winRate') }}</th>
                <th class="text-end">{{ $t('reports.g.orders') }}</th>
                <th class="text-end">{{ $t('reports.g.spend') }}</th>
                <th class="text-end">{{ $t('reports.g.delivery') }}</th>
                <th class="text-end">{{ $t('reports.g.cancelled') }}</th>
                <th class="text-end">{{ $t('reports.g.disputes') }}</th>
                <th class="text-end">{{ $t('reports.g.rating') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in report.suppliers" :key="r.supplier.id">
                <td>
                  <NuxtLink v-if="r.supplier.slug" :to="`/suppliers/${r.supplier.slug}`" class="text-brand-600 hover:underline">{{ r.supplier.name }}</NuxtLink>
                  <span v-else>{{ r.supplier.name }}</span>
                </td>
                <td class="text-end tabular-nums">{{ r.quotes }}</td>
                <td class="text-end tabular-nums">{{ pct(r.win_rate) }}</td>
                <td class="text-end tabular-nums">{{ r.orders }}</td>
                <td class="text-end tabular-nums" dir="ltr">{{ money(r.spend) }}</td>
                <td class="text-end tabular-nums">{{ r.avg_delivery_hours == null ? '—' : $t('reports.hours', { n: r.avg_delivery_hours }) }}</td>
                <td class="text-end tabular-nums">{{ r.cancelled_by_supplier }}</td>
                <td class="text-end tabular-nums">{{ r.disputes }}</td>
                <td class="text-end tabular-nums">
                  {{ r.rating ?? '—' }}<span v-if="r.your_rating != null" class="text-xs text-slate-500"> · {{ $t('reports.g.yours', { n: r.your_rating }) }}</span>
                </td>
              </tr>
              <tr v-if="!report.suppliers.length"><td colspan="9" class="text-slate-500">{{ $t('reports.none') }}</td></tr>
            </tbody>
          </table>
        </section>
      </div>
      <p v-else-if="pending" class="text-sm text-slate-500">{{ $t('common.loading') }}</p>
    </template>
  </div>
</template>
