<script setup lang="ts">
import { Boxes, Pencil, Plus } from 'lucide-vue-next'
import type { Listing, MarketListing, StockItem, StockMove } from '~/types/api'
import { ApiError } from '~/utils/api-error'

/*
 * Stock and automated reordering (roadmap B4). The parts the business keeps, each with a reorder
 * point and quantity. When stock falls to the point, the reorder is prepared (a cart line from
 * the chosen listing, or a line on a draft request) for someone to check. Nothing is ordered on
 * its own.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('stock.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()
const manage = computed(() => auth.can('inventory.manage'))
const canSell = computed(() => !!auth.company?.capabilities?.can_sell)

const filter = ref<'all' | 'low'>('all')
const { data, pending, refresh } = await useAsyncData(
  () => `stock-${auth.company?.id}-${filter.value}`,
  async () => {
    const res = await api<StockItem[]>('/stock-items', { query: { filter: filter.value } })
    return { rows: res.data, counts: (res.meta.counts ?? { all: 0, low: 0, prepared: 0 }) as { all: number; low: number; prepared: number } }
  },
  { watch: [filter] },
)
const tabs = computed(() => [
  { value: 'all' as const, label: t('stock.tabs.all'), count: data.value?.counts.all || null },
  { value: 'low' as const, label: t('stock.tabs.low'), count: data.value?.counts.low || null },
])
const columns = computed(() => [
  { key: 'name', label: t('stock.col.part') },
  { key: 'stock', label: t('stock.col.stock'), align: 'end' as const },
  { key: 'rule', label: t('stock.col.rule') },
  { key: 'buy', label: t('stock.col.buyFrom') },
  { key: 'state', label: t('stock.col.state') },
  { key: 'actions', label: '' },
])

const failure = ref('')
const notice = ref('')
const errorOf = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors ?? {})[0]?.[0] ?? e.message) : String(e))

// ── Add or edit a part ──────────────────────────────────────────────────
const editing = ref<StockItem | 'new' | null>(null)
const form = reactive({
  name: '', oem_number: '', source: 'count' as 'count' | 'listing', on_hand: 0, reorder_point: 2, reorder_qty: 5, active: true,
  own: null as { id: string; title: string } | null,
  buy: null as { id: string; title: string; supplier: string | null } | null,
})
function openForm(item: StockItem | 'new') {
  editing.value = item
  failure.value = ''
  if (item === 'new') {
    Object.assign(form, { name: '', oem_number: '', source: 'count', on_hand: 0, reorder_point: 2, reorder_qty: 5, active: true, own: null, buy: null })
  } else {
    Object.assign(form, {
      name: item.name, oem_number: item.oem_number ?? '', source: item.source, on_hand: item.stock, reorder_point: item.reorder_point,
      reorder_qty: item.reorder_qty, active: item.active, own: item.own_listing,
      buy: item.buy_listing ? { id: item.buy_listing.id, title: item.buy_listing.title, supplier: item.buy_listing.supplier } : null,
    })
  }
}

// Searches: the company's own listings (stock source) and the marketplace (where to buy from).
const ownQ = ref('')
const ownResults = ref<Listing[]>([])
const buyQ = ref('')
const buyResults = ref<MarketListing[]>([])
let ownTimer: ReturnType<typeof setTimeout> | undefined
let buyTimer: ReturnType<typeof setTimeout> | undefined
watch(ownQ, (v) => {
  clearTimeout(ownTimer)
  ownTimer = setTimeout(async () => {
    ownResults.value = v.trim().length < 2 ? [] : (await api<Listing[]>('/inventory', { query: { q: v.trim() } }).catch(() => ({ data: [] as Listing[] }))).data.slice(0, 6)
  }, 300)
})
watch(buyQ, (v) => {
  clearTimeout(buyTimer)
  buyTimer = setTimeout(async () => {
    buyResults.value = v.trim().length < 2 ? [] : (await api<MarketListing[]>('/marketplace/listings', { company: false, query: { q: v.trim(), per_page: 6 } }).catch(() => ({ data: [] as MarketListing[] }))).data
  }, 300)
})
function pickOwn(l: Listing) {
  form.own = { id: l.id, title: l.title }
  if (!form.name) form.name = l.title
  ownQ.value = ''
  ownResults.value = []
}
function pickBuy(l: MarketListing) {
  form.buy = { id: l.id, title: l.title, supplier: l.supplier.name }
  if (!form.name) form.name = l.title
  if (!form.oem_number && l.oem_number) form.oem_number = l.oem_number
  buyQ.value = ''
  buyResults.value = []
}

const saving = ref(false)
async function save() {
  saving.value = true
  failure.value = ''
  const isNew = editing.value === 'new'
  const body = {
    name: form.name.trim() || null, oem_number: form.oem_number.trim() || null,
    own_listing_id: form.source === 'listing' ? form.own?.id ?? null : null,
    ...(isNew && form.source === 'count' ? { on_hand: Number(form.on_hand) } : {}),
    reorder_point: Number(form.reorder_point), reorder_qty: Number(form.reorder_qty),
    buy_listing_id: form.buy?.id ?? null, active: form.active,
  }
  try {
    const res = isNew
      ? await api<StockItem>('/stock-items', { method: 'POST', body })
      : await api<StockItem>(`/stock-items/${(editing.value as StockItem).id}`, { method: 'PUT', body })
    notice.value = res.data.prepared ? t('stock.preparedNow', { name: res.data.name }) : t('stock.saved')
    editing.value = null
    await refresh()
  } catch (e) {
    failure.value = errorOf(e)
  } finally {
    saving.value = false
  }
}
async function remove(item: StockItem) {
  if (!confirm(t('stock.confirmRemove', { name: item.name }))) return
  await api(`/stock-items/${item.id}`, { method: 'DELETE' })
  editing.value = null
  await refresh()
}

// ── Update stock (counted items) ────────────────────────────────────────
const adjusting = ref<StockItem | null>(null)
const adjust = reactive({ reason: 'used' as StockMove['reason'], quantity: 1, note: '' })
const moves = ref<StockMove[]>([])
async function openAdjust(item: StockItem) {
  adjusting.value = item
  editing.value = null
  failure.value = ''
  Object.assign(adjust, { reason: 'used', quantity: 1, note: '' })
  moves.value = ((await api<StockItem & { moves: StockMove[] }>(`/stock-items/${item.id}`).catch(() => null))?.data.moves) ?? []
}
async function saveAdjust() {
  if (!adjusting.value) return
  saving.value = true
  failure.value = ''
  try {
    const res = await api<StockItem>(`/stock-items/${adjusting.value.id}/adjust`, { method: 'POST', body: { ...adjust, quantity: Number(adjust.quantity), note: adjust.note.trim() || null } })
    notice.value = res.data.prepared && !adjusting.value.prepared ? t('stock.preparedNow', { name: res.data.name }) : t('stock.updated', { name: res.data.name, n: res.data.stock })
    adjusting.value = null
    await refresh()
  } catch (e) {
    failure.value = errorOf(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <PageHeader :title="$t('stock.title')" :description="$t('stock.intro')">
      <template #actions>
        <button v-if="manage" type="button" class="btn-primary" @click="openForm('new')"><Plus class="size-4" aria-hidden="true" />{{ $t('stock.add') }}</button>
      </template>
    </PageHeader>

    <p v-if="notice" role="status" class="rounded-lg bg-success-soft p-3 text-sm text-success">{{ notice }}</p>
    <p v-if="data?.counts.prepared" class="rounded-lg bg-brand-50 p-3 text-sm text-slate-700">
      {{ $t('stock.preparedBanner', { n: data.counts.prepared }) }}
      <NuxtLink to="/cart" class="font-medium text-brand-700 hover:underline">{{ $t('stock.openCart') }}</NuxtLink> ·
      <NuxtLink to="/garage/rfqs?status=draft" class="font-medium text-brand-700 hover:underline">{{ $t('stock.openDrafts') }}</NuxtLink>
    </p>

    <!-- Add / edit -->
    <form v-if="editing" class="card space-y-4 p-5" @submit.prevent="save">
      <h2 class="font-semibold text-slate-900">{{ editing === 'new' ? $t('stock.add') : $t('stock.edit', { name: editing.name }) }}</h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="stock-name">{{ $t('stock.name') }}</label>
          <input id="stock-name" v-model="form.name" class="input" maxlength="150" :placeholder="$t('stock.namePlaceholder')">
        </div>
        <div>
          <label class="label" for="stock-oem">{{ $t('stock.oem') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input id="stock-oem" v-model="form.oem_number" class="input" dir="ltr" maxlength="60">
        </div>
      </div>

      <fieldset class="space-y-2">
        <legend class="label">{{ $t('stock.sourceLabel') }}</legend>
        <label class="flex items-center gap-2 text-sm"><input v-model="form.source" type="radio" value="count"> {{ $t('stock.sourceCount') }}</label>
        <label v-if="canSell" class="flex items-center gap-2 text-sm"><input v-model="form.source" type="radio" value="listing"> {{ $t('stock.sourceListing') }}</label>
        <div v-if="form.source === 'count' && editing === 'new'" class="w-40">
          <label class="label" for="stock-onhand">{{ $t('stock.onHand') }}</label>
          <input id="stock-onhand" v-model.number="form.on_hand" type="number" min="0" class="input" dir="ltr">
        </div>
        <div v-if="form.source === 'listing'" class="relative max-w-md">
          <p v-if="form.own" class="text-sm">{{ form.own.title }} <button type="button" class="ms-2 text-brand-700 hover:underline" @click="form.own = null">{{ $t('stock.change') }}</button></p>
          <template v-else>
            <label class="label" for="stock-own">{{ $t('stock.ownSearch') }}</label>
            <input id="stock-own" v-model="ownQ" class="input" type="search" autocomplete="off">
            <ul v-if="ownResults.length" class="absolute inset-x-0 top-full z-20 mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-lg">
              <li v-for="l in ownResults" :key="l.id"><button type="button" class="w-full px-3 py-2 text-start text-sm hover:bg-slate-50" @click="pickOwn(l)">{{ l.title }} <span class="text-slate-500">· {{ $t('stock.inStock', { n: l.stock_qty }) }}</span></button></li>
            </ul>
          </template>
        </div>
      </fieldset>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="stock-point">{{ $t('stock.point') }}</label>
          <input id="stock-point" v-model.number="form.reorder_point" type="number" min="0" class="input" dir="ltr" required>
          <p class="mt-1 text-xs text-slate-500">{{ $t('stock.pointHelp') }}</p>
        </div>
        <div>
          <label class="label" for="stock-qty">{{ $t('stock.qty') }}</label>
          <input id="stock-qty" v-model.number="form.reorder_qty" type="number" min="1" class="input" dir="ltr" required>
        </div>
      </div>

      <div class="relative max-w-xl">
        <p class="label">{{ $t('stock.buyFrom') }}</p>
        <p v-if="form.buy" class="text-sm">
          {{ form.buy.title }} <span class="text-slate-500">· {{ form.buy.supplier }}</span>
          <button type="button" class="ms-2 text-brand-700 hover:underline" @click="form.buy = null">{{ $t('stock.useRequest') }}</button>
        </p>
        <template v-else>
          <p class="text-xs text-slate-500">{{ $t('stock.buyHelp') }}</p>
          <label class="sr-only" for="stock-buy">{{ $t('stock.buySearch') }}</label>
          <input id="stock-buy" v-model="buyQ" class="input mt-1" type="search" autocomplete="off" :placeholder="$t('stock.buySearch')">
          <ul v-if="buyResults.length" class="absolute inset-x-0 top-full z-20 mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-lg">
            <li v-for="l in buyResults" :key="l.id">
              <button type="button" class="w-full px-3 py-2 text-start text-sm hover:bg-slate-50" @click="pickBuy(l)">
                {{ l.title }} <span class="text-slate-500">· {{ l.supplier.name }} · <span dir="ltr">{{ formatMoney(l.price, locale) }}</span></span>
              </button>
            </li>
          </ul>
        </template>
      </div>

      <label v-if="editing !== 'new'" class="flex items-center gap-2 text-sm"><input v-model="form.active" type="checkbox"> {{ $t('stock.active') }}</label>
      <p v-if="failure" role="alert" class="field-error">{{ failure }}</p>
      <div class="flex flex-wrap gap-2">
        <button type="submit" class="btn-primary" :disabled="saving">{{ $t('stock.save') }}</button>
        <button type="button" class="btn-ghost" @click="editing = null">{{ $t('common.cancel') }}</button>
        <button v-if="editing !== 'new'" type="button" class="ms-auto text-sm text-danger hover:underline" @click="remove(editing)">{{ $t('stock.remove') }}</button>
      </div>
    </form>

    <!-- Update stock -->
    <form v-if="adjusting" class="card space-y-3 p-5" @submit.prevent="saveAdjust">
      <h2 class="font-semibold text-slate-900">{{ $t('stock.adjustTitle', { name: adjusting.name, n: adjusting.stock }) }}</h2>
      <div class="flex flex-wrap items-end gap-3">
        <div>
          <label class="label" for="adj-reason">{{ $t('stock.reasonLabel') }}</label>
          <select id="adj-reason" v-model="adjust.reason" class="input">
            <option v-for="r in (['used', 'received', 'count', 'other'] as const)" :key="r" :value="r">{{ $t(`stock.reason.${r}`) }}</option>
          </select>
        </div>
        <div class="w-28">
          <label class="label" for="adj-qty">{{ adjust.reason === 'count' ? $t('stock.countedQty') : $t('stock.howMany') }}</label>
          <input id="adj-qty" v-model.number="adjust.quantity" type="number" :min="adjust.reason === 'count' ? 0 : 1" class="input" dir="ltr" required>
        </div>
        <div class="min-w-48 flex-1">
          <label class="label" for="adj-note">{{ $t('stock.note') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input id="adj-note" v-model="adjust.note" class="input" maxlength="200">
        </div>
        <button type="submit" class="btn-primary" :disabled="saving">{{ $t('stock.update') }}</button>
        <button type="button" class="btn-ghost" @click="adjusting = null">{{ $t('common.cancel') }}</button>
      </div>
      <p v-if="failure" role="alert" class="field-error">{{ failure }}</p>
      <ul v-if="moves.length" class="divide-y divide-slate-100 text-sm">
        <li v-for="m in moves" :key="m.id" class="flex gap-3 py-1.5">
          <span class="w-14 text-end font-medium tabular-nums" :class="m.change < 0 ? 'text-danger' : 'text-success'" dir="ltr">{{ m.change > 0 ? '+' : '' }}{{ m.change }}</span>
          <span class="flex-1 text-slate-700">{{ $t(`stock.reason.${m.reason}`) }}<template v-if="m.note"> · {{ m.note }}</template></span>
          <span class="text-xs text-slate-500">{{ m.user ? `${m.user} · ` : '' }}{{ formatDate(m.at, locale) }}</span>
        </li>
      </ul>
    </form>

    <SegmentedTabs v-model="filter" :tabs="tabs" :label="$t('stock.title')" />

    <DataTable :columns="columns" :rows="data?.rows ?? []" :row-key="(r: StockItem) => r.id" :loading="pending">
      <template #cell-name="{ row }">
        <span class="font-medium" :class="row.active ? '' : 'text-slate-400'">{{ row.name }}</span>
        <span v-if="row.oem_number" class="block font-mono text-xs text-slate-500" dir="ltr">{{ row.oem_number }}</span>
      </template>
      <template #cell-stock="{ row }">
        <span class="font-semibold tabular-nums" :class="row.low ? 'text-danger' : ''">{{ row.stock }}</span>
        <span v-if="row.source === 'listing'" class="block text-xs text-slate-500">{{ $t('stock.fromListing') }}</span>
      </template>
      <template #cell-rule="{ row }">{{ $t('stock.rule', { point: row.reorder_point, qty: row.reorder_qty }) }}</template>
      <template #cell-buy="{ row }">
        <template v-if="row.buy_listing">
          {{ row.buy_listing.supplier }}
          <span v-if="!row.buy_listing.available" class="block text-xs text-warning">{{ $t('stock.notForSale') }}</span>
        </template>
        <span v-else class="text-slate-500">{{ $t('stock.viaRequest') }}</span>
      </template>
      <template #cell-state="{ row }">
        <template v-if="row.prepared">
          <StatusPill status="pending" :label="row.prepared.type === 'cart' ? $t('stock.inCart') : $t('stock.inDraft')" />
          <NuxtLink v-if="row.prepared.rfq" :to="`/garage/rfqs/${row.prepared.rfq.id}`" class="block text-xs text-brand-700 hover:underline" dir="ltr">{{ row.prepared.rfq.reference }}</NuxtLink>
        </template>
        <StatusPill v-else-if="!row.active" status="paused" :label="$t('stock.paused')" />
        <StatusPill v-else-if="row.low" status="overdue" :label="$t('stock.low')" />
        <StatusPill v-else status="active" :label="$t('stock.ok')" />
      </template>
      <template #cell-actions="{ row }">
        <div class="flex justify-end gap-1">
          <button v-if="row.source === 'count'" type="button" class="btn-ghost px-2 py-1 text-sm" @click="openAdjust(row)">{{ $t('stock.updateStock') }}</button>
          <button v-if="manage" type="button" class="btn-ghost px-2 py-1" :aria-label="$t('stock.edit', { name: row.name })" @click="openForm(row)"><Pencil class="size-4" /></button>
        </div>
      </template>
      <template #empty>
        <EmptyState :icon="Boxes" :title="filter === 'low' ? $t('stock.emptyLow') : $t('stock.empty')" :description="$t('stock.emptyHint')" />
      </template>
    </DataTable>
  </div>
</template>
