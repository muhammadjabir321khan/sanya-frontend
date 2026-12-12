<script setup lang="ts">
import { ShieldCheck } from 'lucide-vue-next'
import type { Pagination, WarrantyItem } from '~/types/api'
import type { TableColumn } from '~/utils/table'

// Warranty wallet (roadmap A4): delivered parts under warranty, with a one-tap claim.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.warranties'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const invoice = useInvoice()
const tabNames = ['active', 'expiring', 'expired', 'all'] as const
const filters = reactive({ status: 'active' as (typeof tabNames)[number], q: '', page: 1 })

const { data, pending, refresh } = await useAsyncData(
  () => `warranties-${auth.company?.id}`,
  async () => {
    const res = await api<WarrantyItem[]>('/warranties', { query: { status: filters.status, q: filters.q || undefined, page: filters.page } })
    return { items: res.data, pagination: res.meta.pagination as Pagination, counts: res.meta.counts as Record<string, number>, soon: res.meta.expiring_days as number }
  },
  { watch: [() => auth.company?.id] },
)
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [filters.status, filters.q], () => {
  clearTimeout(timer)
  timer = setTimeout(() => { filters.page = 1; refresh() }, 250)
})
const go = (p: number) => { filters.page = p; refresh() }

const tabs = computed(() => tabNames.map((value) => ({ value, label: t(`warranty.tabs.${value}`), count: data.value?.counts?.[value] ?? null })))
const columns = computed<TableColumn[]>(() => [
  { key: 'part', label: t('warranty.part') },
  { key: 'order', label: t('warranty.order'), hideBelow: 'md' },
  { key: 'until', label: t('warranty.until') },
  { key: 'actions', label: '', align: 'end' },
])
const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const claimLink = (w: WarrantyItem) => ({ path: '/garage/cases/new', query: { order: w.order.id, reason: 'warranty', item: String(w.order_item_id) } })
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.warranties')" :description="$t('warranty.intro')" />

    <DataTable
      :columns="columns"
      :rows="data?.items"
      :row-key="(r) => r.order_item_id"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('nav.warranties')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.status" :tabs="tabs" :label="$t('nav.warranties')" />
        <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('warranty.search')" /></div>
      </template>
      <template #cell-part="{ row: w }">
        <div class="flex min-w-56 items-center gap-3">
          <span class="grid size-9 shrink-0 place-items-center rounded-full" :class="w.state === 'expired' ? 'bg-slate-100 text-slate-400' : 'bg-emerald-50 text-emerald-700'"><ShieldCheck class="size-4" aria-hidden="true" /></span>
          <span class="min-w-0">
            <span class="block truncate font-medium text-slate-900">{{ w.quantity }} × {{ w.part_name }}</span>
            <span class="block text-xs text-slate-500">
              <template v-if="w.part_number"><span dir="ltr">{{ w.part_number }}</span> · </template>{{ w.supplier?.name }}
            </span>
            <span v-if="w.order.vehicle" class="block text-xs text-slate-500">{{ w.order.vehicle }}</span>
          </span>
        </div>
      </template>
      <template #cell-order="{ row: w }">
        <NuxtLink :to="`/garage/orders/${w.order.id}`" class="font-mono text-sm text-brand-600 hover:underline" dir="ltr">{{ w.order.number }}</NuxtLink>
        <span class="block text-xs text-slate-500">{{ $t('warranty.delivered', { date: date(w.delivered_at) }) }}</span>
        <button v-if="w.invoice" type="button" class="text-xs text-slate-600 underline" :disabled="invoice.busy.value" @click="invoice.download(`/orders/${w.order.id}/invoice`, w.invoice.number)">{{ $t('warranty.invoice') }}</button>
      </template>
      <template #cell-until="{ row: w }">
        <span class="block tabular-nums">{{ date(w.warranty_until) }}</span>
        <StatusPill v-if="w.state === 'expired'" status="expired" :label="$t('warranty.state.expired')" />
        <StatusPill v-else :status="w.state === 'expiring' ? 'pending' : 'approved'" :label="$t('warranty.daysLeft', { n: w.days_left })" />
      </template>
      <template #cell-actions="{ row: w }">
        <NuxtLink v-if="w.open_case" :to="`/garage/cases/${w.open_case.id}`" class="btn-ghost text-sm">{{ $t('warranty.openCase', { n: w.open_case.number }) }}</NuxtLink>
        <NuxtLink v-else-if="w.can_claim && auth.can('orders.create')" :to="claimLink(w)" class="btn-secondary text-sm">{{ $t('warranty.claim') }}</NuxtLink>
      </template>
      <template #empty>
        <EmptyState :icon="ShieldCheck" :title="$t(filters.status === 'expired' ? 'warranty.emptyExpired' : 'warranty.empty')" :description="$t('warranty.emptyHelp')" />
      </template>
    </DataTable>
    <p class="mt-3 text-xs text-slate-500">{{ $t('warranty.note', { days: data?.soon ?? 30 }) }}</p>
  </div>
</template>
