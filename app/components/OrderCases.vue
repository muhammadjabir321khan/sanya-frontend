<script setup lang="ts">
import type { Order } from '~/types/api'

/** Returns and disputes raised on an order, linking to each case. */
const props = defineProps<{ order: Order; side: 'buyer' | 'supplier' }>()
const { locale } = useI18n()
const base = computed(() => (props.side === 'buyer' ? '/garage/cases/' : '/supplier/cases/'))
const active = (s: string) => ['open', 'accepted', 'rejected', 'escalated'].includes(s)
</script>

<template>
  <section v-if="order.cases?.length" class="card space-y-2 text-sm" :class="order.cases.some((c) => active(c.status)) ? 'border-warning/30 bg-warning-soft' : ''">
    <h2 class="font-semibold">{{ $t('cases.onOrder') }}</h2>
    <ul class="space-y-1">
      <li v-for="c in order.cases" :key="c.id" class="flex flex-wrap items-center gap-2">
        <NuxtLink :to="`${base}${c.id}`" class="font-mono text-brand-600 hover:underline" dir="ltr">{{ c.number }}</NuxtLink>
        <span>{{ $t(`cases.reason.${c.reason}`) }}</span>
        <span class="rounded-full bg-surface px-2 py-0.5 text-xs ring-1 ring-slate-200">{{ $t(`cases.status.${c.status}`) }}</span>
        <span class="text-xs text-slate-500">{{ formatDate(c.created_at, locale) }}</span>
      </li>
    </ul>
    <p v-if="Number(order.amount_refunded) > 0" class="text-slate-600">{{ $t('cases.refunded', { amount: formatMoney(order.amount_refunded ?? 0, locale) }) }}</p>
  </section>
</template>
