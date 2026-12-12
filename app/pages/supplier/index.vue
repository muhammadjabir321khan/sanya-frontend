<script setup lang="ts">
import { Hourglass, Inbox, ShoppingBag, Trophy } from 'lucide-vue-next'
import type { InventorySummary, SupplierOrderSummary, SupplierRfqSummary } from '~/types/api'

interface ActivityDay { date: string; received: number; quoted: number; rate: number | null; orders: number | null }

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('portal.supplierTitle'), robots: 'noindex' })
const auth = useAuthStore()
const api = useApi()
const key = (name: string) => () => `${name}-${auth.company?.id}`
const opts = { watch: [() => auth.company?.id] }

const { data: rfqs } = await useAsyncData(
  key('srfq-summary'),
  async () => (auth.can('quotations.view') ? (await api<SupplierRfqSummary>('/supplier/rfqs/summary')).data : null),
  opts,
)
const { data: activity } = await useAsyncData(
  key('srfq-activity'),
  async () => (auth.can('quotations.view') ? (await api<ActivityDay[]>('/supplier/rfqs/activity')).data : null),
  opts,
)
const { data: orders } = await useAsyncData(
  key('sorders-summary'),
  async () => (auth.can('orders.view') ? (await api<SupplierOrderSummary>('/supplier/orders/summary')).data : null),
  opts,
)
const { data: summary } = await useAsyncData(
  key('inv-summary'),
  async () => (auth.can('inventory.view') ? (await api<InventorySummary>('/inventory/summary')).data : null),
  opts,
)

// Dates come as Dubai calendar days; parse at noon so the weekday never slips across midnight.
const day = (d: string) => new Date(`${d}T12:00:00`)
const weekday = (d: string, width: 'short' | 'narrow' = 'short') => day(d).toLocaleDateString(locale.value, { weekday: width })

const bars = computed(() =>
  (activity.value ?? []).map((d, i, all) => ({
    key: d.date,
    label: weekday(d.date),
    value: d.rate,
    highlight: i === all.length - 1,
    detail: d.received ? t('overview.rateDetail', { quoted: d.quoted, received: d.received }) : t('overview.noRequests'),
  })),
)
const weekRate = computed(() => {
  const days = activity.value ?? []
  const received = days.reduce((n, d) => n + d.received, 0)
  return received ? Math.round((days.reduce((n, d) => n + d.quoted, 0) / received) * 100) : null
})

const tiles = computed(() =>
  [
    rfqs.value && { key: 'new', icon: Inbox, label: t('quote.newRequests'), value: rfqs.value.new, to: '/supplier/rfqs?tab=new' },
    rfqs.value && { key: 'quoted', icon: Hourglass, label: t('quote.awaitingBuyer'), value: rfqs.value.quoted, to: '/supplier/quotations?status=live' },
    rfqs.value && {
      key: 'won',
      icon: Trophy,
      label: t('quote.won'),
      value: rfqs.value.accepted,
      to: '/supplier/quotations?status=accepted',
      hint: rfqs.value.quote_rate === null ? undefined : t('rfq.quoteRate', { n: Math.round(rfqs.value.quote_rate * 100) }),
    },
    orders.value && { key: 'orders', icon: ShoppingBag, label: t('order.summary.new'), value: orders.value.new, to: '/supplier/orders?status=new' },
  ].filter((x) => !!x),
)

const stock = computed(() => {
  const s = summary.value
  if (!s || !s.total) return null
  const active = s.by_status.active ?? 0
  return {
    active,
    segments: [
      { key: 'in', label: t('overview.inStock'), value: Math.max(0, active - s.low_stock - s.out_of_stock), color: '#4fb3e8' },
      { key: 'low', label: t('inventory.lowStock'), value: s.low_stock, color: '#e4c64a' },
      { key: 'out', label: t('inventory.outOfStock'), value: s.out_of_stock, color: '#f07a7a' },
    ],
  }
})

const tasks = computed(() => {
  const list: { key: string; label: string; count: number; to: string | object; progress: number }[] = []
  const today = activity.value?.at(-1)
  if (rfqs.value) {
    list.push({ key: 'quote', label: t('overview.tasks.quote'), count: rfqs.value.new, to: '/supplier/rfqs?tab=new', progress: rfqs.value.new ? (today?.rate ?? 0) : 1 })
  }
  if (orders.value) {
    list.push({ key: 'confirm', label: t('overview.tasks.confirm'), count: orders.value.new, to: '/supplier/orders?status=new', progress: orders.value.new ? 0 : 1 })
    list.push({ key: 'ship', label: t('overview.tasks.ship'), count: orders.value.to_ship, to: '/supplier/orders?status=active', progress: orders.value.to_ship ? 0 : 1 })
  }
  if (summary.value?.total) {
    const n = summary.value.low_stock + summary.value.out_of_stock
    list.push({ key: 'restock', label: t('overview.tasks.restock'), count: n, to: { path: '/supplier/inventory', query: { status: 'active', stock: 'low' } }, progress: n ? 0 : 1 })
  }
  return list
})
const doneCount = computed(() => tasks.value.filter((x) => !x.count).length)
const showWeek = computed(() => activity.value && activity.value.some((d) => d.orders !== null))
</script>

<template>
  <div class="space-y-5">
    <PageHeader :title="$t('portal.supplierTitle')" :description="auth.company?.name" />

    <div class="grid gap-5 lg:grid-cols-12">
      <!-- Activity -->
      <section v-if="activity" class="card lg:col-span-7">
        <div class="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 class="section-title">{{ $t('overview.activity') }}</h2>
            <p class="mt-0.5 text-xs text-slate-500">{{ $t('overview.activityHint') }}</p>
          </div>
          <p v-if="weekRate !== null" class="text-end">
            <span class="text-2xl font-semibold tracking-tight tabular-nums">{{ weekRate }}%</span>
            <span class="block text-xs text-slate-500">{{ $t('overview.last7') }}</span>
          </p>
        </div>
        <CapsuleBars :title="$t('overview.activity')" :bars="bars" :height="170" />
      </section>

      <!-- Stat tiles -->
      <div v-if="tiles.length" class="grid grid-cols-2 gap-5" :class="activity ? 'lg:col-span-5' : 'lg:col-span-12 lg:grid-cols-4'">
        <NuxtLink v-for="s in tiles" :key="s.key" :to="s.to" class="card group flex flex-col justify-between gap-4 transition hover:bg-slate-100">
          <span class="grid size-10 place-items-center rounded-full bg-slate-950 text-accent-ink">
            <component :is="s.icon" class="size-[18px]" aria-hidden="true" />
          </span>
          <span>
            <span class="block text-3xl font-semibold tracking-tight tabular-nums" :class="{ 'text-accent': s.key !== 'quoted' && s.key !== 'won' && s.value > 0 }">{{ s.value }}</span>
            <span class="mt-0.5 block text-xs text-slate-500">{{ s.label }}</span>
            <span v-if="s.hint" class="block text-xs text-slate-400">{{ s.hint }}</span>
          </span>
        </NuxtLink>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-12">
      <!-- Stock health -->
      <section v-if="stock" class="card lg:col-span-4">
        <div class="mb-5 flex items-center justify-between">
          <h2 class="section-title">{{ $t('overview.stock') }}</h2>
          <NuxtLink to="/supplier/inventory" class="text-xs text-slate-500 hover:text-slate-900">{{ $t('overview.viewAll') }}</NuxtLink>
        </div>
        <DonutChart :title="$t('overview.stock')" :segments="stock.segments" :center="String(stock.active)" :center-label="$t('overview.activeListings')" :size="150" />
        <p class="mt-5 border-t border-slate-200 pt-3 text-xs text-slate-500">
          {{ $t('inventory.publicNow') }}: <span class="font-medium text-slate-900 tabular-nums">{{ summary!.public }}</span>
          · {{ $t('inventory.all') }}: <span class="font-medium text-slate-900 tabular-nums">{{ summary!.total }}</span>
        </p>
      </section>
      <section v-else-if="summary" class="card space-y-3 lg:col-span-4">
        <h2 class="section-title">{{ $t('overview.stock') }}</h2>
        <p class="text-sm text-slate-600">{{ $t('inventory.getStarted') }}</p>
        <div v-if="auth.can('inventory.manage')" class="flex flex-wrap gap-2">
          <NuxtLink to="/supplier/inventory/new" class="btn-primary">{{ $t('inventory.add') }}</NuxtLink>
          <NuxtLink to="/supplier/inventory/import" class="btn-ghost">{{ $t('inventory.importCsv') }}</NuxtLink>
        </div>
      </section>

      <!-- Today -->
      <section v-if="tasks.length" class="card lg:col-span-5">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="section-title">{{ $t('overview.today') }}</h2>
          <span class="text-xs text-slate-500 tabular-nums">{{ $t('overview.doneOf', { done: doneCount, total: tasks.length }) }}</span>
        </div>
        <ul class="space-y-2">
          <li v-for="task in tasks" :key="task.key">
            <NuxtLink :to="task.to" class="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-3 transition hover:bg-slate-100">
              <ProgressRing :value="task.progress" :size="28" />
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ task.label }}</span>
              <StatusPill
                solid
                :tone="task.count ? 'warning' : 'success'"
                :label="task.count ? $t('overview.toDo', { n: task.count }) : $t('overview.done')"
              />
            </NuxtLink>
          </li>
        </ul>
      </section>

      <div class="space-y-5" :class="tasks.length || stock || summary ? 'lg:col-span-3' : 'lg:col-span-12'">
        <!-- Week strip -->
        <section v-if="showWeek" class="card">
          <h2 class="section-title mb-4">{{ $t('overview.week') }}</h2>
          <ol class="grid grid-cols-7 gap-1 text-center">
            <li
              v-for="(d, i) in activity"
              :key="d.date"
              class="flex flex-col items-center gap-1 rounded-full py-2"
              :class="i === activity!.length - 1 ? 'bg-accent text-accent-ink' : ''"
              :title="$t('overview.ordersOn', { n: d.orders ?? 0 })"
            >
              <span class="text-[10px]" :class="i === activity!.length - 1 ? 'font-semibold' : 'text-slate-500'">{{ weekday(d.date, locale === 'ar' ? 'narrow' : 'short') }}</span>
              <span class="text-sm font-semibold tabular-nums">{{ day(d.date).getDate() }}</span>
              <span class="size-1 rounded-full" :class="d.orders ? (i === activity!.length - 1 ? 'bg-accent-ink' : 'bg-accent') : 'bg-transparent'" />
              <span class="sr-only">{{ $t('overview.ordersOn', { n: d.orders ?? 0 }) }}</span>
            </li>
          </ol>
        </section>

        <!-- Sales -->
        <NuxtLink v-if="orders" to="/supplier/orders?status=completed" class="card block transition hover:bg-slate-100">
          <div class="flex items-center justify-between gap-2">
            <h2 class="section-title">{{ $t('overview.sales') }}</h2>
            <span class="text-xs text-slate-500">{{ $t('overview.last30') }}</span>
          </div>
          <p class="mt-4 text-2xl font-semibold tracking-tight tabular-nums" dir="ltr">{{ formatMoney(orders.sales_30d, locale) }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <StatusPill v-if="orders.unpaid > 0" tone="warning" :label="$t('overview.unpaid', { amount: formatMoney(orders.unpaid, locale) })" />
            <StatusPill v-if="orders.in_transit > 0" tone="info" :label="`${$t('order.summary.inTransit')}: ${orders.in_transit}`" />
          </div>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
