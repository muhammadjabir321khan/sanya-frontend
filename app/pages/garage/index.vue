<script setup lang="ts">
import { ChevronRight, ClipboardList, FilePen, MessageSquareQuote, PackageCheck, Plus, Truck } from 'lucide-vue-next'
import type { BuyerOrderSummary, Rfq, RfqSummary } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('portal.garageTitle'), robots: 'noindex' })
const auth = useAuthStore()
const api = useApi()

const { data } = await useAsyncData(
  () => `garage-dash-${auth.company?.id}`,
  async () => {
    if (!auth.can('rfqs.view')) return null
    const [summary, recent] = await Promise.all([api<RfqSummary>('/rfqs/summary'), api<Rfq[]>('/rfqs', { query: { status: 'open' } })])
    return { summary: summary.data, recent: recent.data.slice(0, 5) }
  },
  { watch: [() => auth.company?.id] },
)
const { data: orders } = await useAsyncData(
  () => `garage-orders-${auth.company?.id}`,
  async () => (auth.can('orders.view') ? (await api<BuyerOrderSummary>('/orders/summary')).data : null),
  { watch: [() => auth.company?.id] },
)

const tiles = computed(() =>
  [
    data.value && { key: 'open', icon: ClipboardList, label: t('rfq.tabs.open'), value: data.value.summary.open, to: '/garage/rfqs?status=open' },
    data.value && { key: 'quotes', icon: MessageSquareQuote, label: t('rfq.quotesToReview'), value: data.value.summary.new_quotations, to: '/garage/rfqs?status=open', hot: true },
    orders.value && { key: 'active', icon: PackageCheck, label: t('order.summary.active'), value: orders.value.active, to: '/garage/orders?status=active' },
    orders.value && { key: 'receive', icon: Truck, label: t('order.summary.toReceive'), value: orders.value.to_receive, to: '/garage/orders?status=active', hot: true },
  ].filter((x) => !!x),
)

const tasks = computed(() => {
  const list: { key: string; label: string; count: number; to: string }[] = []
  if (data.value) {
    list.push({ key: 'review', label: t('overview.tasks.review'), count: data.value.summary.new_quotations, to: '/garage/rfqs?status=open' })
    list.push({ key: 'drafts', label: t('overview.tasks.drafts'), count: data.value.summary.drafts, to: '/garage/rfqs?status=draft' })
  }
  if (orders.value) {
    list.push({ key: 'receive', label: t('overview.tasks.receive'), count: orders.value.to_receive, to: '/garage/orders?status=active' })
    list.push({ key: 'pay', label: t('overview.tasks.pay'), count: orders.value.awaiting_payment, to: '/garage/orders?status=all' })
  }
  return list
})
const doneCount = computed(() => tasks.value.filter((x) => !x.count).length)
</script>

<template>
  <div class="space-y-5">
    <PageHeader :title="$t('portal.garageTitle')" :description="auth.company?.name">
      <template #actions>
        <NuxtLink v-if="auth.can('rfqs.create')" to="/garage/rfqs/new" class="btn-primary">
          <Plus class="size-4" aria-hidden="true" />{{ $t('rfq.new') }}
        </NuxtLink>
      </template>
    </PageHeader>

    <div v-if="tiles.length" class="grid grid-cols-2 gap-5 lg:grid-cols-4">
      <NuxtLink v-for="s in tiles" :key="s.key" :to="s.to" class="card flex flex-col gap-4 transition hover:bg-slate-100">
        <span class="grid size-10 place-items-center rounded-full bg-slate-950 text-accent-ink">
          <component :is="s.icon" class="size-[18px]" aria-hidden="true" />
        </span>
        <span>
          <span class="block text-3xl font-semibold tracking-tight tabular-nums" :class="{ 'text-accent': s.hot && s.value > 0 }">{{ s.value }}</span>
          <span class="mt-0.5 block text-xs text-slate-500">{{ s.label }}</span>
        </span>
      </NuxtLink>
    </div>

    <div class="grid gap-5 lg:grid-cols-12">
      <section v-if="data" class="card lg:col-span-7">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="section-title">{{ $t('rfq.openRequests') }}</h2>
          <NuxtLink to="/garage/rfqs" class="text-xs text-slate-500 hover:text-slate-900">{{ $t('overview.viewAll') }}</NuxtLink>
        </div>
        <ul v-if="data.recent.length" class="-mx-2 divide-y divide-slate-100">
          <li v-for="r in data.recent" :key="r.id">
            <NuxtLink :to="`/garage/rfqs/${r.id}`" class="group flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-slate-100">
              <span class="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
                <ClipboardList class="size-4" aria-hidden="true" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{{ r.title }}</span>
                <span class="block text-xs text-slate-500">{{ $t('rfq.quotesN', { n: r.quotations_count ?? 0 }, r.quotations_count ?? 0) }} · {{ relativeTime(r.expires_at, locale) }}</span>
              </span>
              <StatusPill :status="r.status" :label="$t(`rfq.statuses.${r.status}`)" />
              <ChevronRight class="size-4 text-slate-400 rtl:rotate-180" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ul>
        <EmptyState v-else :icon="FilePen" :title="$t('rfq.dashboardEmpty')">
          <div class="flex flex-wrap justify-center gap-2">
            <NuxtLink v-if="auth.can('rfqs.create')" to="/garage/rfqs/new" class="btn-primary">{{ $t('rfq.new') }}</NuxtLink>
            <NuxtLink to="/products" class="btn-secondary">{{ $t('market.title') }}</NuxtLink>
          </div>
        </EmptyState>
      </section>

      <section v-if="tasks.length" class="card" :class="data ? 'lg:col-span-5' : 'lg:col-span-12'">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="section-title">{{ $t('overview.today') }}</h2>
          <span class="text-xs text-slate-500 tabular-nums">{{ $t('overview.doneOf', { done: doneCount, total: tasks.length }) }}</span>
        </div>
        <ul class="space-y-2">
          <li v-for="task in tasks" :key="task.key">
            <NuxtLink :to="task.to" class="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-3 transition hover:bg-slate-100">
              <ProgressRing :value="task.count ? 0 : 1" :size="28" />
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ task.label }}</span>
              <StatusPill solid :tone="task.count ? 'warning' : 'success'" :label="task.count ? $t('overview.toDo', { n: task.count }) : $t('overview.done')" />
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
