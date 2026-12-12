<script setup lang="ts">
import { ArrowLeftRight, ClipboardList, Warehouse } from 'lucide-vue-next'
import type { Pagination, StockCountSummary, StockTransfer, WarehouseBranch, WarehouseRow } from '~/types/api'
import type { ApiError } from '~/utils/api-error'
import type { TableColumn } from '~/utils/table'

// Warehouse management (roadmap A6): stock by branch with bins and reorder levels,
// moves between branches, and stock counts.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.warehouse'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const canManage = computed(() => auth.can('inventory.manage'))
const ids = { branch: useId(), bin: useId(), reorder: useId(), to: useId(), qty: useId(), note: useId(), countBranch: useId(), countNote: useId() }

const view = ref<'stock' | 'counts' | 'transfers'>((['stock', 'counts', 'transfers'] as const).find((v) => v === route.query.view) ?? 'stock')
watch(view, (v) => router.replace({ query: { ...route.query, view: v === 'stock' ? undefined : v } }))
const views = computed(() => [
  { value: 'stock', label: t('wh.views.stock') },
  { value: 'counts', label: t('wh.views.counts') },
  { value: 'transfers', label: t('wh.views.transfers') },
])

/** Branch ids travel as strings in selects: "main" is the main location (null). */
const keyOf = (b: WarehouseBranch | number | null | undefined) => (b == null ? 'main' : String(typeof b === 'number' ? b : b.id))
const idOf = (k: string): number | null => (k === 'main' ? null : Number(k))
const branchName = (b: WarehouseBranch | null) => b?.name ?? t('wh.main')

// ── Stock ───────────────────────────────────────────────────────────────
const filters = reactive({ branch: '', q: '', low: false, page: 1 })
const { data, pending, refresh } = await useAsyncData(
  () => `warehouse-${auth.company?.id}`,
  async () => {
    const res = await api<WarehouseRow[]>('/supplier/warehouse/stock', { query: { branch: filters.branch || undefined, q: filters.q || undefined, low: filters.low ? 1 : undefined, page: filters.page } })
    return { rows: res.data, pagination: res.meta.pagination as Pagination, low: res.meta.low_count as number, branches: res.meta.branches as WarehouseBranch[] }
  },
  { watch: [() => auth.company?.id] },
)
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [filters.branch, filters.q, filters.low], () => {
  clearTimeout(timer)
  timer = setTimeout(() => { filters.page = 1; refresh() }, 250)
})
const go = (p: number) => { filters.page = p; refresh() }
const branches = computed(() => data.value?.branches ?? [])
const locations = computed(() => [{ key: 'main', name: t('wh.main') }, ...branches.value.map((b) => ({ key: String(b.id), name: b.name }))])

const columns = computed<TableColumn[]>(() => [
  { key: 'part', label: t('wh.part') },
  { key: 'branch', label: t('wh.branch'), hideBelow: 'sm' },
  { key: 'quantity', label: t('wh.quantity'), align: 'end' },
  { key: 'bin', label: t('wh.bin'), hideBelow: 'md' },
  { key: 'reorder', label: t('wh.reorder'), align: 'end', hideBelow: 'md' },
  { key: 'actions', label: '', align: 'end' },
])
const rowKey = (r: WarehouseRow) => `${r.listing.id}-${keyOf(r.branch)}`

// One panel at a time: edit bin/reorder level, or move stock.
const panel = ref<{ mode: 'edit' | 'move'; row: WarehouseRow } | null>(null)
const form = reactive({ bin: '', reorder: '' as string | number, to: '', qty: 1 as number, note: '' })
const busy = ref(false)
const error = ref('')
const done = ref('')
function open(mode: 'edit' | 'move', row: WarehouseRow) {
  panel.value = { mode, row }
  error.value = ''
  done.value = ''
  form.bin = row.bin_location ?? ''
  form.reorder = row.reorder_level ?? ''
  form.to = locations.value.find((l) => l.key !== keyOf(row.branch))?.key ?? ''
  form.qty = Math.min(1, row.quantity) || 1
  form.note = ''
}
async function submit() {
  if (!panel.value) return
  const { mode, row } = panel.value
  busy.value = true
  error.value = ''
  try {
    if (mode === 'edit') {
      await api(`/supplier/warehouse/stock/${row.listing.id}`, { method: 'PATCH', body: { branch_id: row.branch?.id ?? null, bin_location: form.bin || null, reorder_level: form.reorder === '' ? null : Number(form.reorder) } })
      done.value = t('wh.saved')
    } else {
      await api('/supplier/warehouse/transfers', { method: 'POST', body: { listing_id: row.listing.id, from_branch_id: row.branch?.id ?? null, to_branch_id: idOf(form.to), quantity: Number(form.qty), note: form.note || null } })
      done.value = t('wh.moved', { n: form.qty, to: locations.value.find((l) => l.key === form.to)?.name ?? '' })
      transfersLoaded.value = false
    }
    panel.value = null
    await refresh()
  } catch (e) {
    const err = e as ApiError
    error.value = err.first('quantity') ?? err.first('to_branch_id') ?? err.first('reorder_level') ?? err.first('bin_location') ?? err.message
  } finally {
    busy.value = false
  }
}

// ── Counts ──────────────────────────────────────────────────────────────
const counts = ref<StockCountSummary[] | null>(null)
const countsLoading = ref(false)
async function loadCounts() {
  countsLoading.value = true
  try { counts.value = (await api<StockCountSummary[]>('/supplier/warehouse/counts')).data } finally { countsLoading.value = false }
}
const newCount = reactive({ branch: 'main', note: '' })
const countError = ref('')
async function startCount() {
  busy.value = true
  countError.value = ''
  try {
    const res = await api<StockCountSummary>('/supplier/warehouse/counts', { method: 'POST', body: { branch_id: idOf(newCount.branch), note: newCount.note || null } })
    await navigateTo(`/supplier/warehouse/counts/${res.data.id}`)
  } catch (e) {
    const err = e as ApiError
    countError.value = err.first('branch_id') ?? err.message
  } finally {
    busy.value = false
  }
}

// ── Transfers ───────────────────────────────────────────────────────────
const transfers = ref<StockTransfer[] | null>(null)
const transfersLoaded = ref(false)
async function loadTransfers() {
  transfers.value = (await api<StockTransfer[]>('/supplier/warehouse/transfers')).data
  transfersLoaded.value = true
}

watch(view, (v) => {
  if (v === 'counts' && !counts.value) loadCounts()
  if (v === 'transfers' && !transfersLoaded.value) loadTransfers()
}, { immediate: true })

const date = (iso: string) => new Date(iso).toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="space-y-4">
    <PageHeader :title="$t('nav.warehouse')" :description="$t('wh.intro')" />
    <SegmentedTabs v-model="view" :tabs="views" :label="$t('nav.warehouse')" />

    <!-- Stock by branch -->
    <template v-if="view === 'stock'">
      <p v-if="done" class="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{{ done }}</p>

      <form v-if="panel" class="card space-y-3 text-sm" @submit.prevent="submit">
        <h2 class="font-semibold">
          {{ panel.mode === 'edit' ? $t('wh.editTitle') : $t('wh.moveTitle') }}:
          <span class="font-normal">{{ panel.row.listing.title }} · {{ branchName(panel.row.branch) }}</span>
        </h2>
        <div v-if="panel.mode === 'edit'" class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label" :for="ids.bin">{{ $t('wh.bin') }}</label>
            <input :id="ids.bin" v-model="form.bin" class="input" dir="ltr" maxlength="40" :placeholder="$t('wh.binHint')">
          </div>
          <div>
            <label class="label" :for="ids.reorder">{{ $t('wh.reorder') }}</label>
            <input :id="ids.reorder" v-model="form.reorder" type="number" min="0" class="input" :placeholder="$t('wh.reorderHint')">
          </div>
        </div>
        <div v-else class="grid gap-3 sm:grid-cols-3">
          <div>
            <label class="label" :for="ids.to">{{ $t('wh.to') }}</label>
            <select :id="ids.to" v-model="form.to" class="input" required>
              <option v-for="l in locations.filter((x) => x.key !== keyOf(panel!.row.branch))" :key="l.key" :value="l.key">{{ l.name }}</option>
            </select>
          </div>
          <div>
            <label class="label" :for="ids.qty">{{ $t('wh.qtyOf', { n: panel.row.quantity }) }}</label>
            <input :id="ids.qty" v-model="form.qty" type="number" min="1" :max="panel.row.quantity" class="input" required>
          </div>
          <div>
            <label class="label" :for="ids.note">{{ $t('wh.note') }}</label>
            <input :id="ids.note" v-model="form.note" class="input" maxlength="200">
          </div>
        </div>
        <p v-if="error" class="field-error">{{ error }}</p>
        <div class="flex gap-2">
          <button type="submit" class="btn-primary" :disabled="busy">{{ panel.mode === 'edit' ? $t('common.save') : $t('wh.move') }}</button>
          <button type="button" class="btn-ghost" @click="panel = null">{{ $t('common.cancel') }}</button>
        </div>
      </form>

      <DataTable :columns="columns" :rows="data?.rows" :row-key="rowKey" :loading="pending" :meta="data?.pagination" :caption="$t('wh.views.stock')" @page="go">
        <template #toolbar>
          <label class="sr-only" :for="ids.branch">{{ $t('wh.branch') }}</label>
          <select :id="ids.branch" v-model="filters.branch" class="input w-auto">
            <option value="">{{ $t('wh.allBranches') }}</option>
            <option v-for="l in locations" :key="l.key" :value="l.key">{{ l.name }}</option>
          </select>
          <label class="flex items-center gap-2 text-sm">
            <input v-model="filters.low" type="checkbox" class="size-4 rounded border-slate-300">
            {{ $t('wh.lowOnly', { n: data?.low ?? 0 }) }}
          </label>
          <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('wh.search')" /></div>
        </template>
        <template #cell-part="{ row: r }">
          <NuxtLink :to="`/supplier/inventory/${r.listing.id}`" class="font-medium text-slate-900 hover:underline">{{ r.listing.title }}</NuxtLink>
          <span class="block text-xs text-slate-500" dir="ltr">{{ [r.listing.sku, r.listing.oem_number].filter(Boolean).join(' · ') }}</span>
          <span class="block text-xs text-slate-500 sm:hidden">{{ branchName(r.branch) }}</span>
        </template>
        <template #cell-branch="{ row: r }">{{ branchName(r.branch) }}</template>
        <template #cell-quantity="{ row: r }">
          <span class="font-medium tabular-nums">{{ r.quantity }}</span>
          <span v-if="r.quantity !== r.listing.total" class="block text-xs text-slate-500">{{ $t('wh.ofTotal', { n: r.listing.total }) }}</span>
          <StatusPill v-if="r.low" status="overdue" :label="$t('wh.low')" />
        </template>
        <template #cell-bin="{ row: r }"><span class="font-mono text-sm" dir="ltr">{{ r.bin_location ?? '—' }}</span></template>
        <template #cell-reorder="{ row: r }"><span class="tabular-nums">{{ r.reorder_level ?? '—' }}</span></template>
        <template #cell-actions="{ row: r }">
          <div v-if="canManage" class="flex justify-end gap-1">
            <button type="button" class="btn-ghost text-sm" @click="open('edit', r)">{{ $t('wh.edit') }}</button>
            <button v-if="r.quantity > 0 && locations.length > 1" type="button" class="btn-ghost text-sm" @click="open('move', r)">
              <ArrowLeftRight class="size-4" aria-hidden="true" />{{ $t('wh.move') }}
            </button>
          </div>
        </template>
        <template #empty>
          <EmptyState :icon="Warehouse" :title="$t(filters.low ? 'wh.emptyLow' : 'wh.empty')" :description="$t('wh.emptyHelp')" />
        </template>
      </DataTable>
      <p class="text-xs text-slate-500">
        {{ $t('wh.note1') }}
        <NuxtLink v-if="!branches.length" to="/settings/branches" class="underline">{{ $t('wh.addBranch') }}</NuxtLink>
      </p>
    </template>

    <!-- Stock counts -->
    <template v-else-if="view === 'counts'">
      <form v-if="canManage" class="card grid gap-3 text-sm sm:grid-cols-[12rem_1fr_auto] sm:items-end" @submit.prevent="startCount">
        <div>
          <label class="label" :for="ids.countBranch">{{ $t('wh.countWhere') }}</label>
          <select :id="ids.countBranch" v-model="newCount.branch" class="input">
            <option v-for="l in locations" :key="l.key" :value="l.key">{{ l.name }}</option>
          </select>
        </div>
        <div>
          <label class="label" :for="ids.countNote">{{ $t('wh.note') }}</label>
          <input :id="ids.countNote" v-model="newCount.note" class="input" maxlength="500" :placeholder="$t('wh.countNoteHint')">
        </div>
        <button type="submit" class="btn-primary" :disabled="busy">{{ $t('wh.startCount') }}</button>
        <p v-if="countError" class="field-error sm:col-span-3">{{ countError }}</p>
      </form>
      <div class="card p-0">
        <ul v-if="counts?.length" class="divide-y divide-slate-100 text-sm">
          <li v-for="c in counts" :key="c.id">
            <NuxtLink :to="`/supplier/warehouse/counts/${c.id}`" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-slate-50">
              <span class="font-mono font-medium" dir="ltr">{{ c.number }}</span>
              <StatusPill :status="c.status" :label="$t(`wh.status.${c.status}`)" />
              <span>{{ branchName(c.branch) }}</span>
              <span class="text-slate-500">{{ $t('wh.countedOf', { done: c.counted ?? 0, total: c.lines ?? 0 }) }}</span>
              <span class="ms-auto text-xs text-slate-500">{{ c.by }} · {{ date(c.created_at) }}</span>
            </NuxtLink>
          </li>
        </ul>
        <EmptyState v-else-if="!countsLoading" :icon="ClipboardList" :title="$t('wh.noCounts')" :description="$t('wh.noCountsHelp')" />
      </div>
    </template>

    <!-- Transfers -->
    <template v-else>
      <div class="card p-0">
        <ul v-if="transfers?.length" class="divide-y divide-slate-100 text-sm">
          <li v-for="m in transfers" :key="m.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <ArrowLeftRight class="size-4 text-slate-400" aria-hidden="true" />
            <span class="font-medium">{{ m.quantity }} × {{ m.listing?.title }}</span>
            <span class="text-slate-500">{{ $t('wh.movedFromTo', { from: m.from_branch ?? $t('wh.main'), to: m.to_branch ?? $t('wh.main') }) }}</span>
            <span v-if="m.note" class="text-slate-500">· {{ m.note }}</span>
            <span class="ms-auto text-xs text-slate-500">{{ m.by ? `${m.by} · ` : '' }}{{ date(m.at) }}</span>
          </li>
        </ul>
        <EmptyState v-else-if="transfersLoaded" :icon="ArrowLeftRight" :title="$t('wh.noTransfers')" :description="$t('wh.noTransfersHelp')" />
      </div>
    </template>
  </div>
</template>
