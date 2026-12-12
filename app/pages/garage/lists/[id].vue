<script setup lang="ts">
import { ArrowLeft, Car, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-vue-next'
import type { BuyAgainResult, PartsListDetail, Vehicle } from '~/types/api'

// One parts list: change quantities, then put everything that is in stock in the cart.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const id = String(route.params.id)

const { data: list, error } = await useAsyncData(`parts-list-${id}`, async () => (await api<PartsListDetail>(`/parts-lists/${id}`)).data)
if (error.value) throw createError({ statusCode: 404, fatal: true })
useSeoMeta({ title: () => list.value?.name ?? t('saved.title'), robots: 'noindex' })
const { data: vehicles } = await useAsyncData('saved-vehicles', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })

const canOrder = computed(() => auth.can('orders.create'))
const busy = ref<string | null>(null)
const failure = ref('')
const result = ref<BuyAgainResult | null>(null)
const money = (v: string | number | null) => (v === null ? '—' : formatMoney(v, locale.value))

async function run(key: string, fn: () => Promise<void>) {
  busy.value = key
  failure.value = ''
  try { await fn() } catch (e) { failure.value = toApiError(e).message } finally { busy.value = null }
}
const setQty = (itemId: number, quantity: number) => run(`q${itemId}`, async () => {
  if (quantity < 1) return
  list.value = (await api<PartsListDetail>(`/parts-lists/${id}/items/${itemId}`, { method: 'PATCH', body: { quantity } })).data
})
const removeItem = (itemId: number) => run(`r${itemId}`, async () => {
  list.value = (await api<PartsListDetail>(`/parts-lists/${id}/items/${itemId}`, { method: 'DELETE' })).data
})
const toCart = () => run('cart', async () => {
  result.value = (await api<BuyAgainResult>(`/parts-lists/${id}/cart`, { method: 'POST' })).data
  await useCartStore().refresh()
})

// Rename / change vehicle
const editing = ref(false)
const form = reactive({ name: '', vehicle_id: '' })
function edit() {
  form.name = list.value?.name ?? ''
  form.vehicle_id = list.value?.vehicle?.id ?? ''
  editing.value = true
}
const save = () => run('save', async () => {
  list.value = (await api<PartsListDetail>(`/parts-lists/${id}`, { method: 'PUT', body: { name: form.name, vehicle_id: form.vehicle_id || null } })).data
  editing.value = false
})
const destroy = () => run('delete', async () => {
  if (!confirm(t('saved.confirmDelete', { name: list.value?.name ?? '' }))) return
  await api(`/parts-lists/${id}`, { method: 'DELETE' })
  await navigateTo('/garage/saved')
})
</script>

<template>
  <div v-if="list" class="space-y-5">
    <NuxtLink to="/garage/saved" class="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft class="size-4 rtl:-scale-x-100" />{{ $t('saved.title') }}</NuxtLink>

    <header class="flex flex-wrap items-start gap-4">
      <div v-if="!editing" class="min-w-0 flex-1">
        <h1 class="text-2xl font-semibold tracking-tight text-slate-950">{{ list.name }}</h1>
        <p class="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <span>{{ $t('saved.items', { n: list.item_count }, list.item_count) }}</span>
          <span v-if="list.vehicle" class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-700"><Car class="size-3.5" />{{ list.vehicle.nickname || list.vehicle.title }}</span>
          <button type="button" class="text-brand-700 hover:underline" @click="edit">{{ $t('saved.rename') }}</button>
        </p>
      </div>
      <form v-else class="grid flex-1 gap-2 sm:grid-cols-[1fr_1fr_auto_auto]" @submit.prevent="save">
        <input v-model="form.name" class="input" maxlength="120" required :aria-label="$t('saved.newListName')">
        <select v-model="form.vehicle_id" class="input" :aria-label="$t('saved.forVehicle')">
          <option value="">{{ $t('saved.anyVehicle') }}</option>
          <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.title }}</option>
        </select>
        <button class="btn-primary" :disabled="busy === 'save'">{{ $t('common.save') }}</button>
        <button type="button" class="btn-ghost" @click="editing = false">{{ $t('common.cancel') }}</button>
      </form>
      <div class="text-end">
        <p class="text-xs text-slate-500">{{ $t('saved.estimate') }}</p>
        <p class="text-2xl font-bold text-slate-950 tabular-nums" dir="ltr">{{ money(list.estimated_total) }}</p>
      </div>
    </header>

    <p v-if="failure" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ failure }}</p>
    <BuyAgainResult v-if="result" :result="result" />

    <section class="glass-panel overflow-hidden rounded-2xl">
      <EmptyState v-if="!list.items.length" :icon="ShoppingCart" :title="$t('saved.emptyList')" :description="$t('saved.emptyListHint')">
        <NuxtLink to="/products" class="btn-primary">{{ $t('saved.browseParts') }}</NuxtLink>
      </EmptyState>
      <ul v-else class="divide-y divide-slate-200/70">
        <li v-for="i in list.items" :key="i.id" class="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-5" :class="i.available ? '' : 'opacity-70'">
          <div class="min-w-48 flex-1">
            <NuxtLink v-if="i.listing" :to="`/products/${i.listing.id}`" class="font-medium text-slate-950 hover:underline">{{ i.listing.title }}</NuxtLink>
            <p v-else class="font-medium text-slate-950">{{ i.title }}</p>
            <p class="text-xs text-slate-500">
              <span v-if="i.oem_number" class="font-mono" dir="ltr">{{ i.oem_number }}</span>
              <template v-if="i.listing"><template v-if="i.oem_number"> · </template>{{ i.listing.supplier.name }}</template>
            </p>
            <p v-if="!i.available" class="text-xs font-medium text-danger">{{ $t('saved.skipped.unavailable') }}</p>
            <p v-else-if="i.in_stock < i.quantity" class="text-xs font-medium text-amber-700">{{ $t('saved.skipped.partial', { n: i.in_stock }) }}</p>
          </div>
          <div class="flex items-center gap-1" dir="ltr">
            <button type="button" class="btn-ghost px-2" :disabled="!!busy || i.quantity <= 1" :aria-label="`− ${i.title}`" @click="setQty(i.id, i.quantity - 1)"><Minus class="size-4" /></button>
            <span class="w-8 text-center tabular-nums">{{ i.quantity }}</span>
            <button type="button" class="btn-ghost px-2" :disabled="!!busy" :aria-label="`+ ${i.title}`" @click="setQty(i.id, i.quantity + 1)"><Plus class="size-4" /></button>
          </div>
          <p class="w-32 text-end tabular-nums" dir="ltr">
            <span class="block font-semibold text-slate-950">{{ money(i.unit_price) }}</span>
            <span class="text-xs text-slate-500">{{ $t('deals.each') }}</span>
          </p>
          <button type="button" class="btn-ghost px-2 text-danger" :disabled="!!busy" :aria-label="`${$t('common.remove')} ${i.title}`" @click="removeItem(i.id)"><Trash2 class="size-4" /></button>
        </li>
      </ul>
    </section>

    <div class="flex flex-wrap items-center gap-3">
      <button v-if="canOrder && list.items.length" type="button" class="btn-primary" :disabled="busy === 'cart'" @click="toCart">
        <ShoppingCart class="size-4" /> {{ $t('saved.addAllToCart') }}
      </button>
      <p class="text-xs text-slate-500">{{ $t('saved.priceNote') }}</p>
      <button type="button" class="ms-auto text-sm text-danger hover:underline" @click="destroy">{{ $t('saved.deleteList') }}</button>
    </div>
  </div>
</template>
