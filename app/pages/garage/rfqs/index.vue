<script setup lang="ts">
import { Repeat, ClipboardList, Plus } from 'lucide-vue-next'
import type { Pagination, Rfq } from '~/types/api'
import type { TableColumn } from '~/utils/table'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.rfqs'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const tabNames = ['open', 'draft', 'closed', 'all'] as const
const filters = reactive({ status: String(route.query.status ?? 'open') as (typeof tabNames)[number], q: String(route.query.q ?? ''), page: Number(route.query.page ?? 1) })

const { data, pending, refresh } = await useAsyncData(
  () => `rfqs-${auth.company?.id}`,
  async () => {
    const res = await api<Rfq[]>('/rfqs', { query: { status: filters.status === 'all' ? undefined : filters.status, q: filters.q || undefined, page: filters.page } })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)

let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [filters.status, filters.q], () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    filters.page = 1
    sync()
  }, 250)
})
function sync() {
  router.replace({ query: { status: filters.status, q: filters.q || undefined, page: filters.page > 1 ? filters.page : undefined } })
  refresh()
}
function go(p: number) {
  filters.page = p
  sync()
}
const tabs = computed(() => tabNames.map((value) => ({ value, label: t(`rfq.tabs.${value}`) })))
const columns = computed<TableColumn[]>(() => [
  { key: 'title', label: t('table.request') },
  { key: 'items', label: t('table.items'), align: 'end', hideBelow: 'md' },
  { key: 'closes', label: t('table.closes'), hideBelow: 'sm' },
  { key: 'quotes', label: t('table.quotes'), align: 'end' },
  { key: 'status', label: t('table.status') },
])
</script>

<template>
  <div>
    <PageHeader :title="$t('nav.rfqs')">
      <template v-if="auth.can('rfqs.create')" #actions>
        <NuxtLink to="/garage/rfqs/templates" class="btn-ghost"><Repeat class="size-4" aria-hidden="true" />{{ $t('procure.tpl.title') }}</NuxtLink>
        <NuxtLink to="/garage/rfqs/new" class="btn-primary"><Plus class="size-4" aria-hidden="true" />{{ $t('rfq.new') }}</NuxtLink>
      </template>
    </PageHeader>

    <WhatsAppOrderCard v-if="auth.can('rfqs.create')" />

    <DataTable
      :columns="columns"
      :rows="data?.items"
      :row-key="(r) => r.id"
      :row-to="(r) => `/garage/rfqs/${r.id}`"
      :loading="pending"
      :meta="data?.pagination"
      :caption="$t('nav.rfqs')"
      @page="go"
    >
      <template #toolbar>
        <SegmentedTabs v-model="filters.status" :tabs="tabs" :label="$t('nav.rfqs')" />
        <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('rfq.searchPlaceholder')" /></div>
      </template>

      <template #cell-title="{ row: r }">
        <NuxtLink :to="`/garage/rfqs/${r.id}`" class="flex min-w-60 items-center gap-3">
          <span class="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500"><ClipboardList class="size-4" aria-hidden="true" /></span>
          <span class="min-w-0">
            <span class="block max-w-80 truncate font-medium text-slate-900">{{ r.title || $t('rfq.untitled') }}</span>
            <span class="block font-mono text-xs text-slate-500" dir="ltr">{{ r.reference || '—' }}</span>
          </span>
        </NuxtLink>
      </template>
      <template #cell-items="{ row: r }">{{ r.items_count ?? 0 }}</template>
      <template #cell-closes="{ row: r }">
        <span v-if="r.expires_at && r.status !== 'draft'" class="whitespace-nowrap text-slate-600" :title="formatDate(r.expires_at, locale)">{{ relativeTime(r.expires_at, locale) }}</span>
        <span v-else class="text-slate-400">—</span>
      </template>
      <template #cell-quotes="{ row: r }">
        <span v-if="r.status !== 'draft'" class="font-medium" :class="r.quotations_count ? 'text-slate-900' : 'text-slate-400'">{{ r.quotations_count ?? 0 }}</span>
        <span v-else class="text-slate-400">—</span>
      </template>
      <template #cell-status="{ row: r }"><StatusPill :status="r.status" :label="$t(`rfq.statuses.${r.status}`)" /></template>

      <template #empty>
        <EmptyState :icon="ClipboardList" :title="filters.status === 'open' ? $t('rfq.emptyOpen') : $t('rfq.empty')">
          <NuxtLink v-if="auth.can('rfqs.create')" to="/garage/rfqs/new" class="btn-primary">{{ $t('rfq.new') }}</NuxtLink>
        </EmptyState>
      </template>
    </DataTable>
  </div>
</template>
