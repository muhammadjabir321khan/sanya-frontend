<script setup lang="ts">
import { Loader2, Plus, Search, Trash2, Wrench } from 'lucide-vue-next'
import type { CustomerSummary, MarketListing, RepairEstimate, Vehicle } from '~/types/api'

/**
 * Builds a repair estimate: parts from the marketplace (the supplier's price is shown as the
 * garage's cost, the garage sets its own price) or typed in, plus labour. VAT is added at the end.
 */
const props = defineProps<{ estimate?: RepairEstimate | null; customer?: CustomerSummary | null }>()
const emit = defineEmits<{ saved: [estimate: RepairEstimate, send: boolean]; cancel: [] }>()
const { t, locale } = useI18n()
const api = useApi()
const money = (v: string | number) => formatMoney(v, locale.value)
const VAT = 5

interface Row { kind: 'part' | 'labour'; listing_id: string | null; supplier: string | null; cost: string | null; name: string; oem_number: string; quantity: number; unit_price: number; optional: boolean }

const e = props.estimate
const preset = props.customer
const form = reactive({
  customer_id: e?.customer?.id ?? preset?.id ?? '',
  customer_name: e?.customer_name ?? preset?.name ?? '',
  customer_phone: e?.customer_phone ?? preset?.phone ?? '',
  vehicle_id: e?.vehicle_id ?? (preset?.vehicles.length === 1 ? preset.vehicles[0]!.id : ''),
  vehicle_label: e?.vehicle_label ?? '',
  plate: e?.plate ?? '',
  odometer_km: e?.odometer_km ?? (null as number | null),
  notes: e?.notes ?? '',
  items: (e?.items ?? []).map<Row>((i) => ({
    kind: i.kind, listing_id: i.available === false ? null : i.listing_id, supplier: i.supplier?.name ?? null, cost: i.cost_price,
    name: i.name, oem_number: i.oem_number ?? '', quantity: Number(i.quantity), unit_price: Number(i.unit_price), optional: i.optional,
  })),
})

const { data: vehicles } = await useAsyncData('estimate-vehicles', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })
watch(() => form.vehicle_id, (id) => {
  const v = vehicles.value.find((x) => x.id === id)
  if (v) form.vehicle_label = v.title
}, { immediate: !e })

// Customers directory (roadmap A7): pick an existing customer as you type, or a new one is added on save.
const linked = ref<{ id: string; name: string; carIds: string[] } | null>(
  e?.customer ? { id: e.customer.id, name: e.customer.name, carIds: [] } : preset ? { id: preset.id, name: preset.name, carIds: preset.vehicles.map((v) => v.id) } : null,
)
const suggestions = ref<CustomerSummary[]>([])
let customerTimer: ReturnType<typeof setTimeout> | undefined
function onCustomerInput() {
  clearTimeout(customerTimer)
  const term = form.customer_name.trim()
  if (linked.value || term.length < 2) { suggestions.value = []; return }
  customerTimer = setTimeout(async () => {
    try { suggestions.value = (await api<CustomerSummary[]>('/customers', { query: { q: term } })).data.slice(0, 5) }
    catch { suggestions.value = [] }
  }, 300)
}
function pickCustomer(c: CustomerSummary) {
  linked.value = { id: c.id, name: c.name, carIds: c.vehicles.map((v) => v.id) }
  form.customer_id = c.id
  form.customer_name = c.name
  form.customer_phone = c.phone ?? ''
  if (!form.vehicle_id && c.vehicles.length === 1) form.vehicle_id = c.vehicles[0]!.id
  suggestions.value = []
}
function unlinkCustomer() {
  linked.value = null
  form.customer_id = ''
}
const theirCars = computed(() => vehicles.value.filter((v) => linked.value?.carIds.includes(v.id)))
const otherCars = computed(() => vehicles.value.filter((v) => !linked.value?.carIds.includes(v.id)))

const line = (r: Row) => Math.round(r.quantity * r.unit_price * 100) / 100
const totals = computed(() => {
  const parts = form.items.filter((r) => r.kind === 'part').reduce((s, r) => s + line(r), 0)
  const labour = form.items.filter((r) => r.kind === 'labour').reduce((s, r) => s + line(r), 0)
  const vat = Math.round((parts + labour) * VAT) / 100
  return { parts, labour, vat, total: parts + labour + vat }
})

// Marketplace search
const q = ref('')
const results = ref<MarketListing[]>([])
const searching = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
watch(q, (term) => {
  clearTimeout(timer)
  if (term.trim().length < 2) { results.value = []; return }
  timer = setTimeout(async () => {
    searching.value = true
    try { results.value = (await api<MarketListing[]>('/marketplace/listings', { company: false, query: { q: term, per_page: 6 } })).data }
    catch { results.value = [] }
    finally { searching.value = false }
  }, 300)
})
function addListing(l: MarketListing) {
  form.items.push({ kind: 'part', listing_id: l.id, supplier: l.supplier.name, cost: l.price, name: l.title, oem_number: l.oem_number ?? '', quantity: 1, unit_price: Number(l.price), optional: false })
  q.value = ''
  results.value = []
}
const addRow = (kind: 'part' | 'labour') => form.items.push({ kind, listing_id: null, supplier: null, cost: null, name: '', oem_number: '', quantity: 1, unit_price: 0, optional: false })

const saving = ref<'save' | 'send' | null>(null)
const errors = ref<Record<string, string[]>>({})
const failure = ref('')
async function submit(send: boolean) {
  saving.value = send ? 'send' : 'save'
  errors.value = {}
  failure.value = ''
  try {
    const body = {
      ...form,
      customer_id: form.customer_id || null,
      vehicle_id: form.vehicle_id || null,
      odometer_km: form.odometer_km || null,
      items: form.items.map((r) => ({ kind: r.kind, listing_id: r.listing_id, name: r.name || null, oem_number: r.oem_number || null, quantity: r.quantity, unit_price: r.unit_price, optional: r.optional })),
    }
    let saved = e
      ? (await api<RepairEstimate>(`/estimates/${e.id}`, { method: 'PUT', body })).data
      : (await api<RepairEstimate>('/estimates', { method: 'POST', body })).data
    if (send) saved = (await api<RepairEstimate>(`/estimates/${saved.id}/send`, { method: 'POST' })).data
    emit('saved', saved, send)
  } catch (err) {
    const apiError = toApiError(err)
    errors.value = apiError.errors
    failure.value = apiError.message
  } finally {
    saving.value = null
  }
}
const err = (key: string) => errors.value[key]?.[0]
const ids = { customer: useId() }
</script>

<template>
  <form class="space-y-5" @submit.prevent="submit(false)">
    <p v-if="failure" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ failure }}</p>

    <section class="card grid gap-4 p-5 sm:grid-cols-2">
      <h2 class="font-semibold text-slate-900 sm:col-span-2">{{ $t('estimate.customer') }}</h2>
      <div class="relative block">
        <label class="label" :for="ids.customer">{{ $t('estimate.customerName') }}</label>
        <input :id="ids.customer" v-model="form.customer_name" class="input" maxlength="100" required autocomplete="off" @input="onCustomerInput" @keydown.escape="suggestions = []">
        <ul v-if="suggestions.length" class="absolute inset-x-0 top-full z-20 mt-1 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg" :aria-label="$t('customers.suggestions')">
          <li v-for="c in suggestions" :key="c.id">
            <button type="button" class="w-full px-3 py-2 text-start text-sm hover:bg-slate-50" @click="pickCustomer(c)">
              <span class="block font-medium text-slate-900">{{ c.name }}</span>
              <span class="block text-xs text-slate-500"><span v-if="c.phone" dir="ltr">{{ c.phone }}</span><template v-if="c.vehicles.length"> · {{ c.vehicles.map((v) => v.nickname || v.title).join(', ') }}</template></span>
            </button>
          </li>
        </ul>
        <p v-if="linked" class="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span>{{ $t('customers.linked') }} <NuxtLink :to="`/garage/customers/${linked.id}`" class="font-medium text-brand-600 hover:underline">{{ linked.name }}</NuxtLink></span>
          <button type="button" class="underline" @click="unlinkCustomer">{{ $t('customers.notThem') }}</button>
        </p>
        <p v-else-if="form.customer_name.trim().length >= 2" class="mt-1 text-xs text-slate-500">{{ $t('customers.willAdd') }}</p>
        <span v-if="err('customer_name') || err('customer_id')" class="text-xs text-danger">{{ err('customer_name') || err('customer_id') }}</span>
      </div>
      <label class="block">
        <span class="label">{{ $t('estimate.customerPhone') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></span>
        <input v-model="form.customer_phone" class="input" maxlength="20" inputmode="tel" dir="ltr" placeholder="+971 50 123 4567">
        <span v-if="err('customer_phone')" class="text-xs text-danger">{{ err('customer_phone') }}</span>
      </label>
      <label v-if="vehicles.length" class="block">
        <span class="label">{{ $t('estimate.fromVehicles') }}</span>
        <select v-model="form.vehicle_id" class="input">
          <option value="">{{ $t('estimate.otherVehicle') }}</option>
          <optgroup v-if="theirCars.length" :label="$t('customers.theirCars', { name: linked?.name })">
            <option v-for="v in theirCars" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} · ${v.title}` : v.title }}</option>
          </optgroup>
          <option v-for="v in otherCars" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} · ${v.title}` : v.title }}</option>
        </select>
      </label>
      <label class="block">
        <span class="label">{{ $t('estimate.vehicle') }}</span>
        <input v-model="form.vehicle_label" class="input" maxlength="120" :placeholder="$t('estimate.vehiclePlaceholder')">
      </label>
      <label class="block">
        <span class="label">{{ $t('estimate.plate') }}</span>
        <input v-model="form.plate" class="input" maxlength="20" dir="ltr">
      </label>
      <label class="block">
        <span class="label">{{ $t('estimate.odometer') }}</span>
        <input v-model.number="form.odometer_km" class="input" type="number" min="0" dir="ltr">
      </label>
      <label class="block sm:col-span-2">
        <span class="label">{{ $t('estimate.notes') }}</span>
        <textarea v-model="form.notes" class="input min-h-20" maxlength="2000" :placeholder="$t('estimate.notesPlaceholder')" />
      </label>
    </section>

    <section class="card p-5">
      <div class="flex flex-wrap items-center gap-3">
        <h2 class="font-semibold text-slate-900">{{ $t('estimate.lines') }}</h2>
        <span v-if="err('items')" class="text-xs text-danger">{{ err('items') }}</span>
      </div>

      <!-- Marketplace part search -->
      <div class="relative mt-4">
        <Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input v-model="q" class="input ps-9" type="search" :placeholder="$t('estimate.searchParts')" :aria-label="$t('estimate.searchParts')">
        <Loader2 v-if="searching" class="absolute end-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-slate-400" aria-hidden="true" />
        <ul v-if="results.length" class="absolute inset-x-0 top-full z-20 mt-1 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <li v-for="l in results" :key="l.id">
            <button type="button" class="flex w-full items-center gap-3 px-3 py-2.5 text-start hover:bg-slate-50" @click="addListing(l)">
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium text-slate-900">{{ l.title }}</span>
                <span class="block truncate text-xs text-slate-500"><span v-if="l.oem_number" dir="ltr" class="font-mono">{{ l.oem_number }} · </span>{{ l.supplier.name }}</span>
              </span>
              <span class="text-sm font-semibold text-slate-900 tabular-nums" dir="ltr">{{ money(l.price) }}</span>
              <Plus class="size-4 text-slate-400" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>

      <div v-if="form.items.length" class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[720px] text-sm">
          <thead>
            <tr class="text-start text-xs text-slate-500">
              <th class="pb-2 text-start font-medium">{{ $t('estimate.item') }}</th>
              <th class="w-24 pb-2 text-start font-medium">{{ $t('estimate.qty') }}</th>
              <th class="w-32 pb-2 text-start font-medium">{{ $t('estimate.unitPrice') }}</th>
              <th class="w-28 pb-2 text-end font-medium">{{ $t('estimate.lineTotal') }}</th>
              <th class="w-20 pb-2 text-center font-medium">{{ $t('estimate.optional') }}</th>
              <th class="w-10 pb-2" />
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="(r, i) in form.items" :key="i" class="align-top">
              <td class="py-2 pe-3">
                <div class="flex items-start gap-2">
                  <span class="mt-2 grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold" :class="r.kind === 'labour' ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-600'" :title="$t(`estimate.kind.${r.kind}`)">
                    <Wrench v-if="r.kind === 'labour'" class="size-3" aria-hidden="true" /><template v-else>P</template>
                  </span>
                  <div class="min-w-0 flex-1 space-y-1">
                    <input v-model="r.name" class="input py-1.5" maxlength="150" :placeholder="$t(r.kind === 'labour' ? 'estimate.labourPlaceholder' : 'estimate.partPlaceholder')" :aria-label="$t('estimate.item')">
                    <p v-if="r.listing_id" class="text-xs text-slate-500">{{ r.supplier }} · {{ $t('estimate.yourCost', { price: money(r.cost ?? 0) }) }}</p>
                    <input v-else-if="r.kind === 'part'" v-model="r.oem_number" class="input py-1 text-xs" maxlength="60" dir="ltr" :placeholder="$t('estimate.oemOptional')" :aria-label="$t('estimate.oemOptional')">
                    <span v-if="err(`items.${i}.name`) || err(`items.${i}.listing_id`)" class="text-xs text-danger">{{ err(`items.${i}.name`) || err(`items.${i}.listing_id`) }}</span>
                  </div>
                </div>
              </td>
              <td class="py-2 pe-3"><input v-model.number="r.quantity" class="input py-1.5" type="number" min="0.1" step="0.1" dir="ltr" :aria-label="$t('estimate.qty')"></td>
              <td class="py-2 pe-3"><input v-model.number="r.unit_price" class="input py-1.5" type="number" min="0" step="0.01" dir="ltr" :aria-label="$t('estimate.unitPrice')"></td>
              <td class="py-2 pt-3.5 text-end font-medium tabular-nums" dir="ltr">{{ money(line(r)) }}</td>
              <td class="py-2 pt-3.5 text-center"><input v-model="r.optional" type="checkbox" class="size-4 accent-ink" :aria-label="$t('estimate.optional')"></td>
              <td class="py-2 text-end"><button type="button" class="btn-ghost px-2 text-danger" :aria-label="$t('common.remove')" @click="form.items.splice(i, 1)"><Trash2 class="size-4" /></button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" @click="addRow('part')"><Plus class="size-4" />{{ $t('estimate.addPart') }}</button>
        <button type="button" class="btn-secondary" @click="addRow('labour')"><Wrench class="size-4" />{{ $t('estimate.addLabour') }}</button>
      </div>

      <dl class="ms-auto mt-5 max-w-xs space-y-1.5 text-sm" dir="ltr">
        <div class="flex justify-between gap-6"><dt class="text-slate-500">{{ $t('estimate.parts') }}</dt><dd class="tabular-nums">{{ money(totals.parts) }}</dd></div>
        <div class="flex justify-between gap-6"><dt class="text-slate-500">{{ $t('estimate.labour') }}</dt><dd class="tabular-nums">{{ money(totals.labour) }}</dd></div>
        <div class="flex justify-between gap-6"><dt class="text-slate-500">{{ $t('estimate.vat', { rate: VAT }) }}</dt><dd class="tabular-nums">{{ money(totals.vat) }}</dd></div>
        <div class="flex justify-between gap-6 border-t border-slate-200 pt-2 text-base font-semibold"><dt>{{ $t('estimate.total') }}</dt><dd class="tabular-nums">{{ money(totals.total) }}</dd></div>
      </dl>
    </section>

    <div class="flex flex-wrap items-center gap-3">
      <button type="button" class="btn-primary" :disabled="!!saving" @click="submit(true)">
        <Loader2 v-if="saving === 'send'" class="size-4 animate-spin" />{{ $t('estimate.saveAndLink') }}
      </button>
      <button class="btn-secondary" :disabled="!!saving">{{ $t('estimate.saveDraft') }}</button>
      <button v-if="estimate" type="button" class="btn-ghost" @click="emit('cancel')">{{ $t('common.cancel') }}</button>
      <p class="text-xs text-slate-500">{{ $t('estimate.privateCost') }}</p>
    </div>
  </form>
</template>
