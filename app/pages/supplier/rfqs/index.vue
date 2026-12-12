<script setup lang="ts">
import { Inbox, Package, Settings2 } from 'lucide-vue-next'
import type { Pagination, Rfq, SupplierRfqSummary } from '~/types/api'
import type { TableColumn } from '~/utils/table'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.rfqs'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

type Tab = 'new' | 'quoted' | 'declined' | 'closed' | 'all'
const tabNames: Tab[] = ['new', 'quoted', 'declined', 'closed', 'all']
const initial = String(route.query.tab ?? 'new') as Tab
const filters = reactive({ tab: tabNames.includes(initial) ? initial : 'new', page: Number(route.query.page ?? 1) })

const { data: summary } = await useAsyncData(() => `srfq-summary-${auth.company?.id}`, async () => (await api<SupplierRfqSummary>('/supplier/rfqs/summary')).data)
const { data, pending, refresh } = await useAsyncData(
  () => `srfqs-${auth.company?.id}`,
  async () => {
    const res = await api<Rfq[]>('/supplier/rfqs', { query: { tab: filters.tab === 'all' ? undefined : filters.tab, page: filters.page } })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)

const tabs = computed(() =>
  tabNames.map((value) => ({
    value,
    label: t(`quote.tabs.${value}`),
    count: value === 'new' ? summary.value?.new : value === 'quoted' ? summary.value?.quoted : null,
  })),
)

watch(() => filters.tab, () => {
  filters.page = 1
  sync()
})
function sync() {
  router.replace({ query: { tab: filters.tab, page: filters.page > 1 ? filters.page : undefined } })
  refresh()
}
function go(p: number) {
  filters.page = p
  sync()
}
const columns = computed<TableColumn[]>(() => [
  { key: 'title', label: t('table.request') },
  { key: 'items', label: t('table.items'), align: 'end', hideBelow: 'md' },
  { key: 'area', label: t('table.area'), hideBelow: 'lg' },
  { key: 'closes', label: t('table.closes'), hideBelow: 'sm' },
  { key: 'quote', label: t('table.yourQuote'), align: 'end' },
  { key: 'status', label: t('table.status') },
])
const unread = (r: Rfq) => r.match?.status === 'notified' || r.match?.status === 'matched'
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.rfqs')" :description="$t('quote.inboxHint')">
      <template #actions>
        <NuxtLink v-if="auth.can('company.update')" to="/settings/company#rfq-preferences" class="btn-secondary">
          <Settings2 class="size-4" aria-hidden="true" />{{ $t('quote.preferencesLink') }}
        </NuxtLink>
      </template>
    </PageHeader>

    <DataTable
      :columns="columns"
      :rows="data?.items"
      :row-key="(r) => r.id"
      :row-to="(r) => `/supplier/rfqs/${r.id}`"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('nav.rfqs')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.tab" :tabs="tabs" :label="$t('nav.rfqs')" />
      </template>

      <template #cell-title="{ row: r }">
        <NuxtLink :to="`/supplier/rfqs/${r.id}`" class="flex min-w-60 items-center gap-3">
          <span class="relative grid size-9 shrink-0 place-items-center rounded-full" :class="unread(r) ? 'bg-lime text-[#1d2405]' : 'bg-slate-100 text-slate-500'">
            <Package class="size-4" aria-hidden="true" />
          </span>
          <span class="min-w-0">
            <span class="block max-w-80 truncate" :class="unread(r) ? 'font-semibold text-slate-950' : 'font-medium text-slate-800'">
              {{ r.title }}<span v-if="unread(r)" class="sr-only"> ({{ $t('quote.unread') }})</span>
            </span>
            <span class="block font-mono text-xs text-slate-500" dir="ltr">{{ r.reference }}</span>
          </span>
        </NuxtLink>
      </template>
      <template #cell-items="{ row: r }">{{ r.items_count ?? 0 }}</template>
      <template #cell-area="{ row: r }"><span class="whitespace-nowrap text-slate-600">{{ r.delivery_area ? $t(`area.${r.delivery_area}`) : '—' }}</span></template>
      <template #cell-closes="{ row: r }">
        <span v-if="r.accepting_quotations" class="whitespace-nowrap text-slate-600" :title="formatDate(r.expires_at, locale)">{{ relativeTime(r.expires_at, locale) }}</span>
        <span v-else class="text-slate-400">—</span>
      </template>
      <template #cell-quote="{ row: r }">
        <span v-if="r.my_quotation" class="font-medium whitespace-nowrap text-slate-900" dir="ltr">{{ formatMoney(r.my_quotation.total_amount, locale) }}</span>
        <span v-else class="text-slate-400">—</span>
      </template>
      <template #cell-status="{ row: r }">
        <StatusPill v-if="r.my_quotation" :status="r.my_quotation.status" :label="$t(`quote.statuses.${r.my_quotation.status}`)" />
        <StatusPill v-else-if="r.match?.status === 'declined'" tone="neutral" :label="$t('rfq.matchStatus.declined')" />
        <StatusPill v-else-if="!r.accepting_quotations" :status="r.status" :label="$t(`rfq.statuses.${r.status}`)" />
        <StatusPill v-else-if="unread(r)" solid tone="warning" :label="$t('quote.tabs.new')" />
        <StatusPill v-else tone="info" :label="$t('rfq.matchStatus.viewed')" />
      </template>

      <template #empty>
        <EmptyState
          :icon="Inbox"
          :title="filters.tab === 'new' ? $t('quote.emptyNewTitle') : $t('quote.empty')"
          :description="filters.tab === 'new' ? $t('quote.emptyHint') : undefined"
        >
          <NuxtLink v-if="filters.tab === 'new' && auth.can('inventory.manage')" to="/supplier/inventory" class="btn-secondary">{{ $t('nav.inventory') }}</NuxtLink>
        </EmptyState>
      </template>
    </DataTable>
  </div>
</template>
