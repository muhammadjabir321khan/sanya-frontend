<script setup lang="ts">
import { ApiError } from '~/utils/api-error'

definePageMeta({ middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('cart.title'), robots: 'noindex' })

const cart = useCartStore()
const errors = ref<Record<number, string>>({})
const busy = ref<number | null>(null)
await callOnce(async () => {
  if (cart.canUse) await cart.refresh()
}, { mode: 'navigation' })

async function setQty(lineId: number, quantity: number) {
  busy.value = lineId
  errors.value = { ...errors.value, [lineId]: '' }
  try {
    await cart.update(lineId, quantity)
  } catch (e) {
    errors.value = { ...errors.value, [lineId]: e instanceof ApiError ? (e.first('quantity') ?? e.message) : String(e) }
  } finally {
    busy.value = null
  }
}

async function remove(lineId: number) {
  busy.value = lineId
  try {
    await cart.remove(lineId)
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
    <h1 class="text-3xl font-semibold tracking-tight text-slate-900">{{ $t('cart.title') }}</h1>

    <p v-if="!cart.canUse" class="pub-card text-slate-600">{{ $t('cart.loginToBuy') }}</p>

    <div v-else-if="!cart.groups.length" class="pub-card space-y-3 text-center">
      <p class="text-slate-600">{{ $t('cart.empty') }}</p>
      <NuxtLink to="/products" class="btn-primary">{{ $t('cart.browse') }}</NuxtLink>
    </div>

    <template v-else>
      <p class="text-sm text-slate-500">{{ $t('cart.oneSupplierNote') }}</p>
      <section v-for="g in cart.groups" :key="g.supplier.id" class="pub-card space-y-4">
        <header class="flex flex-wrap items-baseline justify-between gap-2">
          <NuxtLink :to="`/suppliers/${g.supplier.slug}`" class="font-semibold hover:underline">{{ g.supplier.name }}</NuxtLink>
          <span v-if="g.supplier.area" class="text-sm text-slate-500">{{ $t(`area.${g.supplier.area}`) }}</span>
        </header>

        <ul class="divide-y divide-slate-100">
          <li v-for="l in g.lines" :key="l.id" class="flex flex-wrap items-center gap-3 py-3">
            <img v-if="l.listing.thumb_url" :src="l.listing.thumb_url" alt="" class="size-14 rounded object-cover">
            <div v-else class="size-14 rounded bg-slate-100" />
            <div class="min-w-40 flex-1">
              <NuxtLink :to="`/products/${l.listing.id}`" class="font-medium hover:underline">{{ l.listing.title }}</NuxtLink>
              <p class="text-xs text-slate-500">
                <span v-if="l.listing.oem_number" class="font-mono" dir="ltr">{{ l.listing.oem_number }} · </span>{{ $t(`condition.${l.listing.condition}`) }}
                <span v-if="l.listing.brand"> · {{ l.listing.brand }}</span>
              </p>
              <p v-if="!l.available" class="text-xs font-medium text-danger">
                {{ l.max_quantity ? $t('cart.onlyLeft', { n: l.max_quantity }) : $t('cart.unavailable') }}
              </p>
              <p v-if="errors[l.id]" class="field-error">{{ errors[l.id] }}</p>
            </div>
            <div class="flex items-center gap-1" dir="ltr">
              <button type="button" class="btn-ghost px-2" :disabled="busy === l.id || l.quantity <= 1" :aria-label="`- ${l.listing.title}`" @click="setQty(l.id, l.quantity - 1)">−</button>
              <span class="w-8 text-center tabular-nums">{{ l.quantity }}</span>
              <button type="button" class="btn-ghost px-2" :disabled="busy === l.id || l.quantity >= l.max_quantity" :aria-label="`+ ${l.listing.title}`" @click="setQty(l.id, l.quantity + 1)">+</button>
            </div>
            <p class="w-28 text-end font-medium tabular-nums" dir="ltr">
              {{ formatMoney(l.line_total, locale) }}
              <span class="block text-xs font-normal text-slate-500">{{ l.quantity }} × {{ formatMoney(l.unit_price, locale) }}</span>
              <span v-if="l.agreed_price && Number(l.unit_price) === Number(l.agreed_price)" class="block text-xs font-medium text-emerald-700">{{ $t('procure.agreed.inCart') }}</span>
              <span v-else-if="Number(l.unit_price) < Number(l.listing.list_price)" class="block text-xs font-medium text-emerald-700">{{ $t('deals.saving') }}</span>
            </p>
            <button type="button" class="text-sm text-danger hover:underline" :disabled="busy === l.id" @click="remove(l.id)">{{ $t('common.remove') }}</button>
          </li>
        </ul>

        <footer class="space-y-2 border-t border-slate-100 pt-3 text-sm">
          <div class="flex justify-between"><span>{{ $t('checkout.subtotal') }}</span><span dir="ltr">{{ formatMoney(g.estimate.subtotal, locale) }}</span></div>
          <div class="flex justify-between text-slate-600">
            <span>{{ $t('checkout.deliveryFee') }}</span>
            <span dir="ltr">{{ g.estimate.delivery_fee ? formatMoney(g.estimate.delivery_fee, locale) : $t('checkout.free') }}</span>
          </div>
          <div class="flex justify-between font-semibold"><span>{{ $t('checkout.total') }}</span><span dir="ltr">{{ formatMoney(g.estimate.total, locale) }}</span></div>
          <p class="text-xs text-slate-500">{{ $t('cart.estimateNote') }}</p>
          <p v-if="!g.all_available" class="text-sm text-danger">{{ $t('cart.fixToContinue') }}</p>
          <NuxtLink
            v-else
            :to="{ path: '/checkout', query: { supplier: g.supplier.id } }"
            class="btn-primary"
          >
            {{ $t('cart.checkoutSupplier') }}
          </NuxtLink>
        </footer>
      </section>
    </template>
  </div>
</template>
