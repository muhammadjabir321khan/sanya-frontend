<script setup lang="ts">
import { Handshake, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import type { AgreedPriceRow, Listing } from '~/types/api'

/*
 * Agreed prices (roadmap A12): a supplier gives one customer a lower unit price on a product until
 * a date. That customer pays it in the cart and at checkout; everyone else sees the normal price.
 * Customers are those that ordered from the supplier or saved it.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('procure.agreed.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()
const canEdit = computed(() => auth.can('inventory.manage'))

const state = ref<'active' | 'ended' | 'all'>('active')
const q = ref('')
const { data, refresh, pending } = await useAsyncData(
  () => `agreed-prices-${auth.company?.id}-${state.value}-${q.value}`,
  async () => {
    const res = await api<AgreedPriceRow[]>('/supplier/agreed-prices', { query: { state: state.value, q: q.value || undefined } })
    return { rows: res.data, buyers: (res.meta.buyers ?? []) as { id: string; name: string }[] }
  },
  { watch: [state, q] },
)
const tabs = computed(() => (['active', 'ended', 'all'] as const).map((v) => ({ value: v, label: t(`procure.agreed.states.${v}`) })))
const money = (v: string) => formatMoney(v, locale.value)

// ---- add / edit ----
const editing = ref<AgreedPriceRow | null>(null)
const open = ref(false)
const form = reactive({ buyer_id: '', listing_id: '', price: '', valid_until: '', note: '' })
const productQuery = ref('')
const products = ref<Listing[]>([])
const errors = ref<Record<string, string[]>>({})
const message = ref('')
const busy = ref(false)
const in90 = () => new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10)

function startAdd() {
  editing.value = null
  Object.assign(form, { buyer_id: data.value?.buyers[0]?.id ?? '', listing_id: '', price: '', valid_until: in90(), note: '' })
  productQuery.value = ''
  products.value = []
  errors.value = {}
  open.value = true
}
function startEdit(row: AgreedPriceRow) {
  editing.value = row
  Object.assign(form, { buyer_id: row.buyer.id, listing_id: row.listing.id, price: row.price, valid_until: row.valid_until, note: row.note ?? '' })
  errors.value = {}
  open.value = true
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(productQuery, (v) => {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    products.value = v.trim().length < 2 ? [] : (await api<Listing[]>('/inventory', { query: { q: v.trim() } })).data.slice(0, 20)
  }, 250)
})
const chosen = computed(() => products.value.find((p) => p.id === form.listing_id))

async function save() {
  busy.value = true
  errors.value = {}
  message.value = ''
  try {
    const body = { price: form.price, valid_until: form.valid_until, note: form.note || null }
    if (editing.value) await api(`/supplier/agreed-prices/${editing.value.id}`, { method: 'PUT', body })
    else await api('/supplier/agreed-prices', { method: 'POST', body: { ...body, buyer_id: form.buyer_id, listing_id: form.listing_id } })
    message.value = t('procure.agreed.savedMsg')
    open.value = false
    await refresh()
  } catch (e) {
    const err = toApiError(e)
    errors.value = err.errors ?? { _: [err.message] }
  } finally {
    busy.value = false
  }
}
async function remove(row: AgreedPriceRow) {
  if (!confirm(t('procure.agreed.confirmRemove', { buyer: row.buyer.name, product: row.listing.title }))) return
  await api(`/supplier/agreed-prices/${row.id}`, { method: 'DELETE' })
  await refresh()
}
const err = (k: string) => errors.value[k]?.[0]
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <PageHeader :title="$t('procure.agreed.title')" :description="$t('procure.agreed.intro')">
      <template v-if="canEdit" #actions>
        <button type="button" class="btn-primary" :disabled="!data?.buyers.length" @click="startAdd"><Plus class="size-4" aria-hidden="true" />{{ $t('procure.agreed.add') }}</button>
      </template>
    </PageHeader>

    <p v-if="canEdit && data && !data.buyers.length" class="card text-sm text-slate-600">{{ $t('procure.agreed.noBuyers') }}</p>
    <p v-if="message" class="text-sm text-success" role="status">{{ message }}</p>

    <form v-if="open" class="card grid gap-4 md:grid-cols-2" @submit.prevent="save">
      <h2 class="font-semibold md:col-span-2">{{ editing ? $t('procure.agreed.editTitle') : $t('procure.agreed.add') }}</h2>
      <div>
        <label class="label" for="ap-buyer">{{ $t('procure.agreed.col.customer') }}</label>
        <select id="ap-buyer" v-model="form.buyer_id" class="input" :disabled="!!editing" required>
          <option v-if="editing" :value="editing.buyer.id">{{ editing.buyer.name }}</option>
          <option v-for="b in data?.buyers" v-else :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
        <p v-if="err('buyer_id')" class="field-error">{{ err('buyer_id') }}</p>
      </div>
      <div>
        <template v-if="editing">
          <p class="label">{{ $t('procure.agreed.col.product') }}</p>
          <p class="py-2 font-medium">{{ editing.listing.title }} <span class="text-sm text-slate-500">· {{ $t('procure.agreed.listPrice', { price: money(editing.listing.list_price) }) }}</span></p>
        </template>
        <template v-else>
          <label class="label" for="ap-find">{{ $t('procure.agreed.findProduct') }}</label>
          <input id="ap-find" v-model="productQuery" type="search" class="input" :placeholder="$t('procure.agreed.findHint')">
          <select v-if="products.length" v-model="form.listing_id" class="input mt-2" :aria-label="$t('procure.agreed.col.product')" required>
            <option value="" disabled>{{ $t('procure.agreed.pick') }}</option>
            <option v-for="p in products" :key="p.id" :value="p.id">{{ p.title }}{{ p.oem_number ? ` · ${p.oem_number}` : '' }} · {{ money(p.price) }}</option>
          </select>
          <p v-if="chosen" class="mt-1 text-xs text-slate-500">{{ $t('procure.agreed.listPrice', { price: money(chosen.price) }) }}</p>
          <p v-if="err('listing_id')" class="field-error">{{ err('listing_id') }}</p>
        </template>
      </div>
      <div>
        <label class="label" for="ap-price">{{ $t('procure.agreed.priceLabel') }}</label>
        <input id="ap-price" v-model="form.price" type="number" min="0.01" step="0.01" inputmode="decimal" class="input" required dir="ltr">
        <p v-if="err('price')" class="field-error">{{ err('price') }}</p>
      </div>
      <div>
        <label class="label" for="ap-until">{{ $t('procure.agreed.col.until') }}</label>
        <input id="ap-until" v-model="form.valid_until" type="date" class="input" required>
        <p v-if="err('valid_until')" class="field-error">{{ err('valid_until') }}</p>
      </div>
      <div class="md:col-span-2">
        <label class="label" for="ap-note">{{ $t('procure.agreed.note') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input id="ap-note" v-model="form.note" class="input" maxlength="255">
      </div>
      <p v-if="err('_')" class="field-error md:col-span-2">{{ err('_') }}</p>
      <div class="flex gap-2 md:col-span-2">
        <button type="submit" class="btn-primary" :disabled="busy || (!editing && !form.listing_id)">{{ busy ? $t('common.loading') : $t('procure.agreed.save') }}</button>
        <button type="button" class="btn-ghost" @click="open = false">{{ $t('common.cancel') }}</button>
      </div>
    </form>

    <div class="flex flex-wrap items-center gap-3">
      <SegmentedTabs v-model="state" :tabs="tabs" :label="$t('procure.agreed.title')" />
      <SearchField v-model="q" class="min-w-56 flex-1" :placeholder="$t('procure.agreed.search')" />
    </div>

    <EmptyState v-if="!data?.rows.length" :icon="Handshake" :title="$t('procure.agreed.empty')" :description="$t('procure.agreed.emptyHint')" class="card" />
    <div v-else class="card overflow-x-auto p-0" :aria-busy="pending">
      <table class="dt min-w-[760px]">
        <thead>
          <tr>
            <th class="text-start">{{ $t('procure.agreed.col.customer') }}</th>
            <th class="text-start">{{ $t('procure.agreed.col.product') }}</th>
            <th class="text-end">{{ $t('procure.agreed.col.listPrice') }}</th>
            <th class="text-end">{{ $t('procure.agreed.col.agreed') }}</th>
            <th class="text-end">{{ $t('procure.agreed.col.until') }}</th>
            <th class="text-end"><span class="sr-only">{{ $t('insights.col.action') }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in data.rows" :key="r.id">
            <td class="font-medium">{{ r.buyer.name }}</td>
            <td>
              <NuxtLink :to="`/supplier/inventory/${r.listing.id}`" class="hover:underline">{{ r.listing.title }}</NuxtLink>
              <p class="text-xs text-slate-500">
                <span v-if="r.listing.oem_number" class="font-mono" dir="ltr">{{ r.listing.oem_number }}</span>
                <span v-if="r.note"> · {{ r.note }}</span>
              </p>
            </td>
            <td class="text-end tabular-nums text-slate-500" dir="ltr">{{ money(r.listing.list_price) }}</td>
            <td class="text-end font-semibold tabular-nums" dir="ltr">{{ money(r.price) }}</td>
            <td class="text-end">
              {{ formatDay(r.valid_until, locale) }}
              <StatusPill v-if="!r.active" class="ms-1" :label="$t('procure.agreed.ended')" tone="neutral" />
            </td>
            <td class="whitespace-nowrap text-end">
              <template v-if="canEdit">
                <button type="button" class="btn-ghost h-8 px-2" :aria-label="$t('procure.agreed.edit', { buyer: r.buyer.name, product: r.listing.title })" @click="startEdit(r)"><Pencil class="size-4" aria-hidden="true" /></button>
                <button type="button" class="btn-ghost h-8 px-2 text-danger" :aria-label="$t('procure.agreed.remove', { buyer: r.buyer.name, product: r.listing.title })" @click="remove(r)"><Trash2 class="size-4" aria-hidden="true" /></button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
