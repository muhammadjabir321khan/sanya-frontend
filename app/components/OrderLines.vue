<script setup lang="ts">
import type { Order } from '~/types/api'

defineProps<{ order: Order }>()
const { locale } = useI18n()
</script>

<template>
  <section class="card">
    <ul class="divide-y divide-slate-100">
      <li v-for="i in order.items" :key="i.id" class="flex flex-wrap items-baseline gap-2 py-2 text-sm">
        <div class="min-w-40 flex-1">
          <NuxtLink v-if="i.listing_id" :to="`/products/${i.listing_id}`" class="font-medium hover:underline">{{ i.part_name }}</NuxtLink>
          <span v-else class="font-medium">{{ i.part_name }}</span>
          <p class="text-xs text-slate-500">
            <span v-if="i.part_number" class="font-mono" dir="ltr">{{ i.part_number }} · </span>{{ $t(`condition.${i.condition}`) }}
            <span v-if="i.manufacturer"> · {{ i.manufacturer }}</span>
            <span v-if="i.warranty_days"> · {{ $t('market.warranty', { n: i.warranty_days }, i.warranty_days) }}</span>
            <span v-if="i.return_days"> · {{ $t('market.returns', { n: i.return_days }, i.return_days) }}</span>
          </p>
        </div>
        <span class="tabular-nums text-slate-600" dir="ltr">{{ i.quantity }} × {{ formatMoney(i.unit_price, locale) }}</span>
        <span class="w-28 text-end font-medium tabular-nums" dir="ltr">{{ formatMoney(i.line_total, locale) }}</span>
      </li>
    </ul>
    <dl class="ms-auto mt-3 max-w-xs space-y-1 border-t border-slate-100 pt-3 text-sm">
      <div class="flex justify-between"><dt>{{ $t('checkout.subtotal') }}</dt><dd dir="ltr">{{ formatMoney(order.subtotal, locale) }}</dd></div>
      <div class="flex justify-between text-slate-600">
        <dt>{{ $t('checkout.deliveryFee') }}</dt>
        <dd dir="ltr">{{ Number(order.delivery_fee) ? formatMoney(order.delivery_fee, locale) : order.delivery_waived ? $t('rewards.freeWithVoucher') : $t('checkout.free') }}</dd>
      </div>
      <div class="flex justify-between font-semibold"><dt>{{ $t('checkout.total') }}</dt><dd dir="ltr">{{ formatMoney(order.total, locale) }}</dd></div>
      <p v-if="order.vat_registered" class="text-xs text-slate-500">{{ $t('checkout.vat') }} {{ formatMoney(order.vat_amount, locale) }}</p>
    </dl>
  </section>
</template>
