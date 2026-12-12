<script setup lang="ts">
import { Package, PackagePlus, Upload } from 'lucide-vue-next'
import type { InventorySummary, Listing, ListingStatus, Pagination } from '~/types/api'
import type { TableColumn, TableSort } from '~/utils/table'
import { parseSort, sortParam } from '~/utils/table'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.inventory'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const canManage = computed(() => auth.can('inventory.manage'))

type View = 'all' | 'active' | 'low' | 'out' | 'paused' | 'draft' | 'blocked'
const viewOf = (status: string, stock: string): View => (stock === 'low' || stock === 'out' ? stock : ((status || 'all') as View))
const filters = reactive({
  q: String(route.query.q ?? ''),
  view: viewOf(String(route.query.status ?? ''), String(route.query.stock ?? '')),
  page: Number(route.query.page ?? 1),
  sort: parseSort(route.query.sort, { key: 'updated', dir: 'desc' }) as TableSort | null,
})
const query = computed(() => ({
  q: filters.q || undefined,
  status: filters.view === 'all' ? undefined : filters.view === 'low' || filters.view === 'out' ? 'active' : filters.view,
  stock: filters.view === 'low' || filters.view === 'out' ? filters.view : undefined,
  sort: filters.sort?.key,
  dir: filters.sort?.dir,
  page: filters.page > 1 ? filters.page : undefined,
}))

const { data: summary } = await useAsyncData(() => `inv-summary-${auth.company?.id}`, async () => (await api<InventorySummary>('/inventory/summary')).data)
const { data, pending, refresh } = await useAsyncData(
  () => `inventory-${auth.company?.id}`,
  async () => {
    const res = await api<Listing[]>('/inventory', { query: query.value })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)

function sync() {
  const { sort: _s, dir: _d, ...rest } = query.value
  router.replace({ query: { ...rest, sort: sortParam(filters.sort) === '-updated' ? undefined : sortParam(filters.sort) } })
  refresh()
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => filters.q, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    filters.page = 1
    sync()
  }, 250)
})
watch(() => [filters.view, filters.sort], () => {
  filters.page = 1
  sync()
})
function go(p: number) {
  filters.page = p
  sync()
}

const views = computed(() => {
  const s = summary.value
  const list: { value: View; label: string; count?: number | null }[] = [
    { value: 'all', label: t('inventory.all'), count: s?.total },
    { value: 'active', label: t('inventory.statuses.active'), count: s?.by_status.active },
    { value: 'low', label: t('inventory.lowStock'), count: s?.low_stock },
    { value: 'out', label: t('inventory.outOfStock'), count: s?.out_of_stock },
  ]
  for (const st of ['paused', 'draft', 'blocked'] as const) if (s?.by_status[st]) list.push({ value: st, label: t(`inventory.statuses.${st}`), count: s.by_status[st] })
  return list
})

const columns = computed<TableColumn[]>(() => [
  { key: 'title', label: t('inventory.listing'), sortable: true },
  { key: 'condition', label: t('inventory.condition'), hideBelow: 'md' },
  { key: 'price', label: t('inventory.price'), align: 'end', sortable: true },
  { key: 'stock', label: t('inventory.stock'), align: 'end', sortable: true },
  { key: 'status', label: t('inventory.status'), hideBelow: 'sm' },
  { key: 'updated', label: t('table.updated'), align: 'end', sortable: true, firstDir: 'desc', hideBelow: 'lg' },
])

// Quick stock receive from the list
const quick = ref<{ id: string; qty: number | null } | null>(null)
const quickError = ref('')
async function receive() {
  if (!quick.value?.qty) return
  quickError.value = ''
  try {
    await api(`/inventory/${quick.value.id}/stock`, { method: 'POST', body: { type: 'received', quantity: quick.value.qty } })
    quick.value = null
    await refresh()
  } catch (e) {
    quickError.value = (e as { message: string }).message
  }
}

const stockClass = { in: '', low: 'text-warning font-semibold', out: 'text-danger font-semibold' }
const listingTone = { active: 'success', paused: 'warning', draft: 'neutral', blocked: 'danger' } as const
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.inventory')" :description="summary ? $t('inventory.publicCount', { n: summary.public }) : undefined">
      <template v-if="canManage" #actions>
        <NuxtLink to="/supplier/inventory/matches" class="btn-ghost">{{ $t('match.title') }}</NuxtLink>
        <NuxtLink to="/supplier/inventory/import" class="btn-secondary"><Upload class="size-4" aria-hidden="true" />{{ $t('inventory.importCsv') }}</NuxtLink>
        <NuxtLink to="/supplier/inventory/new" class="btn-primary"><PackagePlus class="size-4" aria-hidden="true" />{{ $t('inventory.add') }}</NuxtLink>
      </template>
    </PageHeader>

    <div v-if="summary && !summary.company_verified" class="mb-5 rounded-xl border border-warning/30 bg-warning-soft p-3 text-sm text-warning">
      {{ $t('inventory.notVerified') }}
      <NuxtLink to="/settings/company" class="font-medium underline">{{ $t('inventory.completeVerification') }}</NuxtLink>
    </div>

    <DataTable
      v-model:sort="filters.sort"
      :columns="columns"
      :rows="data?.items"
      :row-key="(l) => l.id"
      :row-to="(l) => `/supplier/inventory/${l.id}`"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('nav.inventory')"
      :empty-icon="Package"
      :empty-title="summary?.total ? $t('inventory.noMatch') : $t('inventory.empty')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.view" :tabs="views" :label="$t('inventory.status')" />
        <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('inventory.searchPlaceholder')" /></div>
      </template>

      <template #cell-title="{ row: l }">
        <NuxtLink :to="`/supplier/inventory/${l.id}`" class="flex min-w-56 items-center gap-3">
          <img v-if="l.thumb_url" :src="l.thumb_url" alt="" class="size-9 shrink-0 rounded-lg object-cover">
          <span v-else class="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400"><Package class="size-4" aria-hidden="true" /></span>
          <span class="min-w-0">
            <span class="block truncate font-medium text-slate-900">{{ l.title }}</span>
            <span class="block truncate font-mono text-xs text-slate-500" dir="ltr">{{ [l.oem_number, l.sku].filter(Boolean).join(' · ') || '—' }}</span>
          </span>
        </NuxtLink>
      </template>
      <template #cell-condition="{ row: l }">
        <span class="rounded-full px-2 py-0.5 text-xs whitespace-nowrap" :class="conditionClass(l.condition)">{{ $t(`condition.${l.condition}`) }}</span>
      </template>
      <template #cell-price="{ row: l }"><span class="whitespace-nowrap" dir="ltr">{{ formatMoney(l.price, locale) }}</span></template>
      <template #cell-stock="{ row: l }">
        <span class="inline-flex items-center gap-2">
          <span :class="stockClass[l.stock_state]">{{ l.stock_qty }}</span>
          <button v-if="canManage" type="button" class="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 hover:text-slate-900" @click="quick = { id: l.id, qty: null }; quickError = ''">+ {{ $t('inventory.receive') }}</button>
        </span>
      </template>
      <template #cell-status="{ row: l }">
        <span class="inline-flex items-center gap-1.5">
          <StatusPill :tone="listingTone[l.status as ListingStatus]" :label="$t(`inventory.statuses.${l.status}`)" />
          <span v-if="l.is_public" class="text-xs text-success" :title="$t('inventory.public')">● {{ $t('inventory.public') }}</span>
        </span>
      </template>
      <template #cell-updated="{ row: l }"><span class="text-xs whitespace-nowrap text-slate-500">{{ relativeTime(l.updated_at, locale) }}</span></template>

      <template #row-after="{ row: l, colspan }">
        <tr v-if="quick?.id === l.id" class="dt-static bg-slate-50">
          <td :colspan="colspan">
            <form class="flex flex-wrap items-center justify-end gap-2" @submit.prevent="receive">
              <label class="text-sm" :for="`q-${l.id}`">{{ $t('inventory.receivedQty') }}</label>
              <input :id="`q-${l.id}`" v-model.number="quick.qty" type="number" min="1" class="input w-24" dir="ltr" required>
              <button class="btn-primary h-9">{{ $t('common.save') }}</button>
              <button type="button" class="btn-ghost h-9" @click="quick = null">{{ $t('common.cancel') }}</button>
              <p v-if="quickError" class="field-error w-full text-end">{{ quickError }}</p>
            </form>
          </td>
        </tr>
      </template>

      <template v-if="!summary?.total" #empty>
        <EmptyState :icon="Package" :title="$t('inventory.empty')">
          <div v-if="canManage" class="flex flex-wrap justify-center gap-2">
            <NuxtLink to="/supplier/inventory/new" class="btn-primary">{{ $t('inventory.add') }}</NuxtLink>
            <NuxtLink to="/supplier/inventory/import" class="btn-secondary">{{ $t('inventory.importCsv') }}</NuxtLink>
          </div>
        </EmptyState>
      </template>
    </DataTable>
  </div>
</template>
