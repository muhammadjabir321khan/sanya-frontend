<script setup lang="ts">
import { ShoppingBag } from 'lucide-vue-next'
import type { Order, Pagination } from '~/types/api'
import type { TableColumn, TableSort } from '~/utils/table'
import { parseSort, sortParam } from '~/utils/table'

/** Order list with tabs, search and sorting, for the buyer (/orders) or the supplier (/supplier/orders). */
const props = defineProps<{ audience: 'buyer' | 'supplier' }>()
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const supplier = computed(() => props.audience === 'supplier')
const tabNames = computed(() => (supplier.value ? ['new', 'active', 'completed', 'cancelled', 'all'] : ['active', 'completed', 'cancelled', 'all']))
const filters = reactive({
  status: String(route.query.status ?? (supplier.value ? 'new' : 'all')),
  q: String(route.query.q ?? ''),
  page: Number(route.query.page ?? 1),
  sort: parseSort(route.query.sort, { key: 'created', dir: 'desc' }) as TableSort | null,
})
const base = computed(() => (supplier.value ? '/supplier/orders' : '/orders'))
const linkBase = computed(() => (supplier.value ? '/supplier/orders' : '/garage/orders'))

const { data, pending, refresh } = await useAsyncData(
  () => `orders-${props.audience}-${auth.company?.id}`,
  async () => {
    const res = await api<Order[]>(base.value, {
      query: {
        status: filters.status === 'all' ? undefined : filters.status, q: filters.q || undefined, page: filters.page,
        sort: filters.sort?.key, dir: filters.sort?.dir,
      },
    })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)

function sync() {
  const s = sortParam(filters.sort)
  router.replace({ query: { status: filters.status, q: filters.q || undefined, page: filters.page > 1 ? filters.page : undefined, sort: s === '-created' ? undefined : s } })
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
watch(() => [filters.status, filters.sort], () => {
  filters.page = 1
  sync()
})
function go(p: number) {
  filters.page = p
  sync()
}

const tabs = computed(() => tabNames.value.map((value) => ({ value, label: t(`order.tabs.${value}`) })))
const columns = computed<TableColumn[]>(() => [
  { key: 'number', label: t('order.number') },
  { key: 'party', label: supplier.value ? t('order.buyer') : t('order.supplier') },
  { key: 'items', label: t('table.items'), align: 'end', hideBelow: 'md' },
  { key: 'delivery', label: t('order.delivery'), hideBelow: 'lg' },
  { key: 'created', label: t('table.date'), sortable: true, firstDir: 'desc', hideBelow: 'sm' },
  { key: 'total', label: t('table.total'), align: 'end', sortable: true, firstDir: 'desc' },
  { key: 'status', label: t('table.status') },
])
</script>

<template>
  <div>
    <PageHeader :title="$t('order.title')" />

    <DataTable
      v-model:sort="filters.sort"
      :columns="columns"
      :rows="data?.items"
      :row-key="(o) => o.id"
      :row-to="(o) => `${linkBase}/${o.id}`"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('order.title')"
      :empty-icon="ShoppingBag"
      :empty-title="$t('order.empty')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.status" :tabs="tabs" :label="$t('order.title')" />
        <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('order.search')" /></div>
      </template>

      <template #cell-number="{ row: o }">
        <NuxtLink :to="`${linkBase}/${o.id}`" class="font-mono text-[13px] font-medium whitespace-nowrap text-slate-900 hover:underline" dir="ltr">{{ o.number }}</NuxtLink>
        <span v-if="o.po_number" class="block text-xs whitespace-nowrap text-slate-500">{{ $t('po.short') }} <span dir="ltr">{{ o.po_number }}</span></span>
      </template>
      <template #cell-party="{ row: o }">
        <span class="block max-w-64 truncate">{{ (supplier ? o.buyer?.name : o.supplier?.name) ?? '—' }}</span>
      </template>
      <template #cell-items="{ row: o }">{{ o.items_count ?? 0 }}</template>
      <template #cell-delivery="{ row: o }"><span class="whitespace-nowrap text-slate-600">{{ $t(`order.deliveryMethods.${o.delivery_method}`) }}</span></template>
      <template #cell-created="{ row: o }">
        <span class="whitespace-nowrap text-slate-600" :title="formatDate(o.created_at, locale)">{{ relativeTime(o.created_at, locale) }}</span>
      </template>
      <template #cell-total="{ row: o }"><span class="font-medium whitespace-nowrap text-slate-900" dir="ltr">{{ formatMoney(o.total, locale) }}</span></template>
      <template #cell-status="{ row: o }"><StatusPill :status="o.status" :label="$t(`order.statuses.${o.status}`)" /></template>

      <template v-if="!supplier" #empty>
        <EmptyState :icon="ShoppingBag" :title="$t('order.empty')">
          <NuxtLink to="/products" class="btn-primary">{{ $t('cart.browse') }}</NuxtLink>
        </EmptyState>
      </template>
    </DataTable>
  </div>
</template>
