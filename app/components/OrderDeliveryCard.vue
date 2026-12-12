<script setup lang="ts">
import type { Order } from '~/types/api'

/** Delivery, payments and proof photos: same on both sides. */
defineProps<{ order: Order }>()
const { locale } = useI18n()
</script>

<template>
  <section class="card space-y-3 text-sm">
    <div v-if="order.delivery">
      <h2 class="flex flex-wrap items-center gap-2 font-semibold">
        {{ $t('order.delivery') }}
        <span class="rounded-full px-2 py-0.5 text-xs font-normal" :class="deliveryStatusClass(order.delivery.status)">{{ $t(`delivery.statuses.${order.delivery.status}`) }}</span>
      </h2>
      <p class="text-slate-600">
        {{ order.delivery.company ?? $t('order.ownDriver') }}
        <template v-if="order.delivery.driver">
          · {{ order.delivery.driver.name }}
          <a v-if="order.delivery.driver.phone" :href="`tel:${order.delivery.driver.phone}`" class="text-brand-600 hover:underline" dir="ltr">{{ order.delivery.driver.phone }}</a>
        </template>
      </p>
      <p v-if="order.delivery.recipient_name">{{ $t('order.receivedBy', { name: order.delivery.recipient_name }) }}</p>
      <p v-if="order.delivery.failure_reason && order.delivery.status === 'failed'" class="text-danger">{{ $t('order.failed', { reason: order.delivery.failure_reason }) }}</p>
      <div v-if="order.delivery.proofs.length" class="mt-2 flex flex-wrap gap-2">
        <a v-for="p in order.delivery.proofs" :key="p.id" :href="p.url" target="_blank" rel="noopener" class="text-center text-xs text-slate-500">
          <img :src="p.thumb_url" :alt="$t('order.proofs')" class="size-20 rounded object-cover">
          {{ p.tag ? $t(`delivery.${p.tag === 'pickup' ? 'pickup' : 'dropoff'}`) : '' }}
        </a>
      </div>
    </div>

    <div>
      <h2 class="flex flex-wrap items-center gap-2 font-semibold">
        {{ $t('order.payments') }}
        <span class="rounded-full px-2 py-0.5 text-xs font-normal" :class="paymentStatusClass(order.payment_status)">{{ $t(`order.paymentStatuses.${order.payment_status}`) }}</span>
      </h2>
      <p class="text-slate-600">
        {{ $t(`order.paymentMethods.${order.payment_method}`) }} ·
        <span dir="ltr">{{ $t('order.paidOf', { paid: formatMoney(order.amount_paid, locale), total: formatMoney(order.total, locale) }) }}</span>
      </p>
      <ul v-if="order.payments?.some((p) => p.status !== 'pending' && p.status !== 'cancelled')" class="mt-1 space-y-1 text-xs text-slate-600">
        <li v-for="p in order.payments.filter((p) => p.status === 'paid')" :key="p.id">
          <span dir="ltr">{{ formatMoney(p.amount, locale) }}</span> · {{ $t(`order.paymentMethods.${p.method}`) }}
          <span v-if="p.reference" class="font-mono" dir="ltr"> {{ p.reference }}</span> · {{ formatDate(p.paid_at, locale) }}
        </li>
      </ul>
    </div>
  </section>
</template>
