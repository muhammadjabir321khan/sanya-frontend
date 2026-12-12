<script setup lang="ts">
import { FileText, Plus } from 'lucide-vue-next'
import type { EstimateSummary, Pagination } from '~/types/api'
import type { TableColumn } from '~/utils/table'

// Repair estimates sent to car owners.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.estimates'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const tabNames = ['all', 'draft', 'sent', 'approved', 'declined'] as const
const filters = reactive({ status: 'all' as (typeof tabNames)[number], q: '', page: 1 })

const { data, pending, refresh } = await useAsyncData(
  () => `estimates-${auth.company?.id}`,
  async () => {
    const res = await api<EstimateSummary[]>('/estimates', { query: { status: filters.status === 'all' ? undefined : filters.status, q: filters.q || undefined, page: filters.page } })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [filters.status, filters.q], () => {
  clearTimeout(timer)
  timer = setTimeout(() => { filters.page = 1; refresh() }, 250)
})
const go = (p: number) => { filters.page = p; refresh() }

const tabs = computed(() => tabNames.map((value) => ({ value, label: t(`estimate.tabs.${value}`) })))
const columns = computed<TableColumn[]>(() => [
  { key: 'customer', label: t('estimate.customer') },
  { key: 'vehicle', label: t('estimate.vehicle'), hideBelow: 'md' },
  { key: 'total', label: t('estimate.total'), align: 'end' },
  { key: 'status', label: t('table.status') },
])
const money = (v: string) => formatMoney(v, locale.value)
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.estimates')" :description="$t('estimate.intro')">
      <template #actions>
        <NuxtLink to="/garage/estimates/new" class="btn-primary"><Plus class="size-4" aria-hidden="true" />{{ $t('estimate.new') }}</NuxtLink>
      </template>
    </PageHeader>

    <DataTable
      :columns="columns"
      :rows="data?.items"
      :row-key="(r) => r.id"
      :row-to="(r) => `/garage/estimates/${r.id}`"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('nav.estimates')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.status" :tabs="tabs" :label="$t('nav.estimates')" />
        <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('estimate.searchPlaceholder')" /></div>
      </template>
      <template #cell-customer="{ row: r }">
        <NuxtLink :to="`/garage/estimates/${r.id}`" class="flex min-w-56 items-center gap-3">
          <span class="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500"><FileText class="size-4" aria-hidden="true" /></span>
          <span class="min-w-0">
            <span class="block truncate font-medium text-slate-900">{{ r.customer_name }}</span>
            <span class="block text-xs text-slate-500" dir="ltr">{{ r.number }}</span>
          </span>
        </NuxtLink>
      </template>
      <template #cell-vehicle="{ row: r }">
        <span class="text-slate-700">{{ r.vehicle_label || '—' }}</span>
        <span v-if="r.plate" class="block text-xs text-slate-500" dir="ltr">{{ r.plate }}</span>
      </template>
      <template #cell-total="{ row: r }">
        <span class="font-medium tabular-nums" dir="ltr">{{ money(r.approved_total ?? r.total) }}</span>
      </template>
      <template #cell-status="{ row: r }">
        <StatusPill :status="r.status" :label="$t(`estimate.status.${r.status}`)" />
        <span v-if="r.status === 'sent' && r.viewed_at" class="ms-2 text-xs text-slate-500">{{ $t('estimate.viewed') }}</span>
      </template>
      <template #empty>
        <EmptyState :icon="FileText" :title="$t('estimate.empty')" :description="$t('estimate.emptyHint')">
          <NuxtLink to="/garage/estimates/new" class="btn-primary">{{ $t('estimate.new') }}</NuxtLink>
        </EmptyState>
      </template>
    </DataTable>
  </div>
</template>
