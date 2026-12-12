<script setup lang="ts">
import type { Listing, ListingImage, Pagination, StockMovement } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const canManage = computed(() => auth.can('inventory.manage'))
const id = String(route.params.id)

const { data: listing, error: loadError } = await useAsyncData(`listing-${id}`, async () => (await api<Listing>(`/inventory/${id}`)).data)
if (loadError.value) throw createError({ statusCode: 404, statusMessage: t('inventory.notFound') })
useSeoMeta({ title: () => listing.value?.title ?? '', robots: 'noindex' })

const images = ref<ListingImage[]>(listing.value?.images ?? [])
const justCreated = ref(route.query.created === '1')
const saved = ref(false)
const formKey = ref(0)

function onSaved(l: Listing) {
  listing.value = l
  saved.value = true
  justCreated.value = false
  setTimeout(() => (saved.value = false), 3000)
}

// ---- stock ----
const { data: movements, refresh: refreshMovements } = await useAsyncData(`movements-${id}`, async () => {
  const res = await api<StockMovement[]>(`/inventory/${id}/movements`)
  return { items: res.data, pagination: res.meta.pagination as Pagination }
})
const stock = reactive({ type: 'received' as 'received' | 'damaged' | 'adjustment', quantity: null as number | null, reason: '' })
const stockError = ref<ApiError | null>(null)
const stockSaving = ref(false)
async function adjust() {
  stockSaving.value = true
  stockError.value = null
  try {
    const res = await api<Listing>(`/inventory/${id}/stock`, { method: 'POST', body: { ...stock, reason: stock.reason || null } })
    listing.value = { ...listing.value!, ...res.data }
    Object.assign(stock, { quantity: null, reason: '' })
    await refreshMovements()
  } catch (e) {
    stockError.value = e as ApiError
  } finally {
    stockSaving.value = false
  }
}

async function remove() {
  if (!confirm(t('inventory.confirmDelete'))) return
  await api(`/inventory/${id}`, { method: 'DELETE' })
  await navigateTo('/supplier/inventory')
}

const dateFmt = (iso: string) => new Date(iso).toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE', { dateStyle: 'medium', timeStyle: 'short' })
</script>

<template>
  <div v-if="listing" class="mx-auto max-w-3xl space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <NuxtLink to="/supplier/inventory" class="text-sm text-brand-600 hover:underline">‹ {{ $t('nav.inventory') }}</NuxtLink>
      <NuxtLink v-if="listing.is_public" :to="`/products/${listing.id}`" target="_blank" class="ms-auto text-sm text-brand-600 hover:underline">{{ $t('inventory.viewPublic') }} ↗</NuxtLink>
    </div>
    <h1 class="text-2xl font-semibold">{{ listing.title }}</h1>

    <div v-if="listing.status === 'blocked'" class="rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
      <p class="font-medium">{{ $t('inventory.blocked') }}</p>
      <p>{{ listing.blocked_reason }}</p>
    </div>
    <div v-else-if="justCreated" class="rounded-lg border border-success/30 bg-success-soft p-3 text-sm text-success">{{ $t('inventory.createdAddPhotos') }}</div>
    <p v-if="saved" class="text-sm text-success" role="status">{{ $t('common.saved') }}</p>

    <section class="card space-y-3">
      <h2 class="font-semibold">{{ $t('inventory.photos') }}</h2>
      <ListingImages v-model="images" :listing-id="listing.id" :can-manage="canManage" />
    </section>

    <section class="card space-y-4">
      <div class="flex items-baseline justify-between">
        <h2 class="font-semibold">{{ $t('inventory.stock') }}</h2>
        <p class="text-2xl font-semibold tabular-nums" :class="{ 'text-warning': listing.stock_state === 'low', 'text-danger': listing.stock_state === 'out' }">
          {{ listing.stock_qty }}
        </p>
      </div>
      <form v-if="canManage" class="grid gap-2 sm:grid-cols-[1fr_120px_2fr_auto]" @submit.prevent="adjust">
        <select v-model="stock.type" class="input" :aria-label="$t('inventory.stockAction')">
          <option value="received">{{ $t('inventory.movement.received') }}</option>
          <option value="damaged">{{ $t('inventory.movement.damaged') }}</option>
          <option value="adjustment">{{ $t('inventory.movement.adjustment') }}</option>
        </select>
        <input v-model.number="stock.quantity" type="number" :min="stock.type === 'adjustment' ? 0 : 1" class="input" dir="ltr" required :aria-label="$t('inventory.quantity')"
               :placeholder="stock.type === 'adjustment' ? $t('inventory.counted') : $t('inventory.quantity')">
        <input v-model="stock.reason" class="input" maxlength="255" :placeholder="$t('inventory.reason')" :aria-label="$t('inventory.reason')">
        <button class="btn-primary" :disabled="stockSaving">{{ $t('common.save') }}</button>
        <p v-if="stockError" class="field-error sm:col-span-4">{{ stockError.first('quantity') ?? stockError.message }}</p>
      </form>
      <ul v-if="movements?.items.length" class="divide-y divide-slate-100 text-sm">
        <li v-for="m in movements.items" :key="m.id" class="flex flex-wrap items-center gap-x-3 py-2">
          <span class="w-14 text-end font-mono tabular-nums" :class="m.quantity > 0 ? 'text-success' : 'text-danger'" dir="ltr">{{ m.quantity > 0 ? '+' : '' }}{{ m.quantity }}</span>
          <span>{{ $t(`inventory.movement.${m.type}`) }}</span>
          <span v-if="m.branch" class="text-slate-500">{{ $t('inventory.movementBranch', { branch: m.branch }) }}</span>
          <span v-if="m.reason" class="text-slate-500">· {{ m.reason }}</span>
          <span class="ms-auto text-xs text-slate-500">{{ m.user ? `${m.user} · ` : '' }}{{ dateFmt(m.created_at) }} · {{ $t('inventory.balance', { n: m.balance_after }) }}</span>
        </li>
      </ul>
    </section>

    <PricingEditor :key="`pricing-${listing.price}`" :listing-id="listing.id" :can-manage="canManage" />

    <ListingForm v-if="canManage" :key="formKey" :listing="listing" @saved="onSaved" />

    <div v-if="canManage" class="border-t border-slate-200 pt-4">
      <button type="button" class="text-sm text-danger hover:underline" @click="remove">{{ $t('inventory.delete') }}</button>
    </div>
  </div>
</template>
