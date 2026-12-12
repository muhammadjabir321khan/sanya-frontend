<script setup lang="ts">
import { FileText } from 'lucide-vue-next'
import type { Pagination, Quotation } from '~/types/api'
import type { TableColumn } from '~/utils/table'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.quotations'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const tabNames = ['all', 'live', 'draft', 'accepted', 'rejected', 'closed'] as const
const filters = reactive({ status: String(route.query.status ?? 'all') as (typeof tabNames)[number], page: Number(route.query.page ?? 1) })

const { data, pending, refresh } = await useAsyncData(
  () => `squotes-${auth.company?.id}`,
  async () => {
    const res = await api<Quotation[]>('/supplier/quotations', { query: { status: filters.status === 'all' ? undefined : filters.status, page: filters.page } })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)
watch(() => filters.status, () => {
  filters.page = 1
  sync()
})
function sync() {
  router.replace({ query: { status: filters.status === 'all' ? undefined : filters.status, page: filters.page > 1 ? filters.page : undefined } })
  refresh()
}
function go(p: number) {
  filters.page = p
  sync()
}
const tabs = computed(() => tabNames.map((value) => ({ value, label: t(`quote.filters.${value}`) })))
const columns = computed<TableColumn[]>(() => [
  { key: 'rfq', label: t('table.request') },
  { key: 'sent', label: t('table.sent'), hideBelow: 'sm' },
  { key: 'revision', label: t('table.revision'), align: 'end', hideBelow: 'md' },
  { key: 'total', label: t('table.total'), align: 'end' },
  { key: 'status', label: t('table.status') },
])
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.quotations')" />

    <DataTable
      :columns="columns"
      :rows="data?.items"
      :row-key="(q) => q.id"
      :row-to="(q) => (q.rfq ? `/supplier/rfqs/${q.rfq.id}` : undefined)"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('nav.quotations')"
      :empty-icon="FileText"
      :empty-title="$t('quote.noQuotations')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.status" :tabs="tabs" :label="$t('nav.quotations')" />
      </template>

      <template #cell-rfq="{ row: q }">
        <NuxtLink :to="`/supplier/rfqs/${q.rfq?.id}`" class="block min-w-56">
          <span class="block max-w-80 truncate font-medium text-slate-900">{{ q.rfq?.title }}</span>
          <span class="block font-mono text-xs text-slate-500" dir="ltr">{{ q.rfq?.reference }}</span>
        </NuxtLink>
      </template>
      <template #cell-sent="{ row: q }"><span class="whitespace-nowrap text-slate-600">{{ q.submitted_at ? formatDate(q.submitted_at, locale) : '—' }}</span></template>
      <template #cell-revision="{ row: q }"><span class="text-slate-600">{{ q.revision }}</span></template>
      <template #cell-total="{ row: q }"><span class="font-medium whitespace-nowrap text-slate-900" dir="ltr">{{ formatMoney(q.total_amount, locale) }}</span></template>
      <template #cell-status="{ row: q }"><StatusPill :status="q.status" :label="$t(`quote.statuses.${q.status}`)" /></template>
    </DataTable>
  </div>
</template>
