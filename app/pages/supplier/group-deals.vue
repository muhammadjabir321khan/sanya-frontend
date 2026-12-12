<script setup lang="ts">
import type { Listing, SupplierGroupDeal } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

// Group deals (roadmap B6): a lower price on one listing that unlocks if garages together reach a
// quantity (or a number of garages) by a deadline of up to 14 days. Reached: each commitment
// becomes a normal COD order for you to confirm. Not reached: nothing happens.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('group.supplierTitle'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const companyKey = computed(() => auth.company?.id)

const { data: deals, refresh } = await useAsyncData(
  () => `supplier-group-deals-${companyKey.value}`,
  async () => (await api<SupplierGroupDeal[]>('/supplier/group-deals')).data,
  { default: () => [] as SupplierGroupDeal[], watch: [companyKey] },
)
const { data: listings } = await useAsyncData(
  () => `group-listings-${companyKey.value}`,
  async () => (await api<Listing[]>('/inventory', { query: { status: 'active', stock: 'in' } })).data,
  { default: () => [] as Listing[], watch: [companyKey] },
)

const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 86_400_000)
  d.setMinutes(0, 0, 0)
  const pad = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`
}
const form = reactive({ listing: '', deal_price: '' as number | '', target_type: 'quantity' as 'quantity' | 'buyers', target: 10, max_per_buyer: '' as number | '', deadline: inDays(7), note: '' })
const chosen = computed(() => listings.value.find((l) => l.id === form.listing) ?? null)
const saving = computed(() => (chosen.value && form.deal_price ? Math.round((1 - Number(form.deal_price) / Number(chosen.value.price)) * 100) : null))

const busy = ref(false)
const message = ref('')
const error = ref<ApiError | null>(null)
async function publish() {
  busy.value = true
  message.value = ''
  error.value = null
  try {
    message.value = (await api('/supplier/group-deals', {
      method: 'POST',
      body: { ...form, max_per_buyer: form.max_per_buyer || undefined, note: form.note || undefined, deadline: new Date(form.deadline).toISOString() },
    })).message
    form.listing = ''
    form.deal_price = ''
    form.note = ''
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

async function cancel(d: SupplierGroupDeal) {
  const reason = prompt(t('group.cancelReason'))
  if (!reason) return
  error.value = null
  try {
    message.value = (await api(`/supplier/group-deals/${d.id}/cancel`, { method: 'POST', body: { reason } })).message
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  }
}

const money = (v: number | string) => formatMoney(v, locale.value)
const when = (iso: string) => new Date(iso).toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' })
const statusClass: Record<string, string> = {
  open: 'bg-info-soft text-info', closing: 'bg-warning-soft text-warning', settling: 'bg-warning-soft text-warning',
  reached: 'bg-success-soft text-success', failed: 'bg-slate-200 text-slate-600', cancelled: 'bg-slate-200 text-slate-600',
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('group.supplierTitle') }}</h1>
      <p class="mt-1 max-w-3xl text-sm text-slate-600">{{ $t('group.supplierIntro') }}</p>
    </div>

    <p v-if="message" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ message }}</p>
    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.first(Object.keys(error.errors)[0] ?? '') ?? error.message }}</p>

    <form v-if="auth.can('inventory.manage')" class="card space-y-4" @submit.prevent="publish">
      <h2 class="text-lg font-semibold">{{ $t('group.newDeal') }}</h2>
      <div class="grid gap-4 md:grid-cols-3">
        <div class="md:col-span-2">
          <label class="label" for="gd-listing">{{ $t('group.listing') }}</label>
          <select id="gd-listing" v-model="form.listing" class="input" required>
            <option value="" disabled>{{ $t('group.chooseListing') }}</option>
            <option v-for="l in listings" :key="l.id" :value="l.id">{{ l.title }} — {{ money(l.price) }} · {{ $t('group.inStock', { n: l.stock_qty }) }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="gd-price">{{ $t('group.dealPrice') }}</label>
          <input id="gd-price" v-model.number="form.deal_price" type="number" min="0.01" step="0.01" class="input" required>
          <p v-if="saving !== null" class="mt-1 text-xs text-slate-500">{{ $t('group.savingHint', { pct: saving }) }}</p>
        </div>
        <div>
          <label class="label" for="gd-type">{{ $t('group.targetType') }}</label>
          <select id="gd-type" v-model="form.target_type" class="input">
            <option value="quantity">{{ $t('group.byQuantity') }}</option>
            <option value="buyers">{{ $t('group.byBuyers') }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="gd-target">{{ $t('group.target') }}</label>
          <input id="gd-target" v-model.number="form.target" type="number" min="2" class="input" required>
        </div>
        <div>
          <label class="label" for="gd-max">{{ $t('group.maxPerBuyer') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input id="gd-max" v-model.number="form.max_per_buyer" type="number" min="1" class="input">
        </div>
        <div>
          <label class="label" for="gd-deadline">{{ $t('group.deadlineLabel') }}</label>
          <input id="gd-deadline" v-model="form.deadline" type="datetime-local" class="input" :min="inDays(1)" :max="inDays(14)" required>
        </div>
        <div class="md:col-span-2">
          <label class="label" for="gd-note">{{ $t('group.note') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input id="gd-note" v-model="form.note" class="input" maxlength="500">
        </div>
      </div>
      <p class="text-xs text-slate-500">{{ $t('group.rules') }}</p>
      <button type="submit" class="btn-primary" :disabled="busy">{{ $t('group.publish') }}</button>
    </form>

    <section class="card space-y-3">
      <h2 class="text-lg font-semibold">{{ $t('group.yourDeals') }}</h2>
      <p v-if="!deals.length" class="text-sm text-slate-500">{{ $t('common.none') }}</p>
      <ul v-else class="divide-y divide-slate-100">
        <li v-for="d in deals" :key="d.id" class="grid gap-3 py-4 md:grid-cols-[2fr_2fr_1fr]">
          <div>
            <NuxtLink :to="`/group-deals/${d.id}`" class="font-medium hover:underline">{{ d.listing?.title }}</NuxtLink>
            <p class="text-sm tabular-nums" dir="ltr">{{ money(d.deal_price) }} <span class="text-slate-400 line-through">{{ money(d.regular_price) }}</span></p>
            <p class="text-xs text-slate-500">{{ $t('group.deadline', { date: when(d.deadline) }) }}</p>
          </div>
          <div>
            <GroupDealProgress :deal="d" />
            <p v-if="d.orders.length" class="mt-2 text-xs text-slate-600">
              {{ $t('group.ordersPlaced') }}
              <template v-for="(o, i) in d.orders" :key="o.id"><span v-if="i">, </span><NuxtLink :to="`/supplier/orders/${o.id}`" class="text-brand-700 hover:underline">{{ o.number }}</NuxtLink></template>
            </p>
            <p v-if="d.failed" class="mt-1 text-xs text-danger">{{ $t('group.someFailed', { n: d.failed }) }}</p>
          </div>
          <div class="flex flex-col items-start gap-2 md:items-end">
            <span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass[d.status]">{{ $t(`group.status.${d.status}`) }}</span>
            <button v-if="d.status === 'open' && auth.can('inventory.manage')" type="button" class="text-sm text-danger hover:underline" @click="cancel(d)">{{ $t('group.cancel') }}</button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
