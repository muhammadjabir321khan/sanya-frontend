<script setup lang="ts">
import { BadgeCheck, Car, Clock } from 'lucide-vue-next'
import type { Order } from '~/types/api'

defineProps<{ order: Order; side: 'buyer' | 'supplier' }>()
const { locale } = useI18n()
const when = (iso: string) => new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE' : 'en-AE', { day: 'numeric', month: 'short', year: 'numeric' })
</script>

<template>
  <section v-if="order.vehicle" class="card space-y-2 text-sm">
    <h2 class="flex items-center gap-2 font-semibold"><Car class="size-4 text-slate-500" aria-hidden="true" />{{ $t('fit.title') }}</h2>
    <p v-if="order.vehicle.label" class="font-medium">{{ order.vehicle.label }}</p>
    <p v-if="order.vehicle.vin" class="text-slate-600">{{ $t('fit.vin') }}: <span class="font-mono" dir="ltr">{{ order.vehicle.vin }}</span></p>
    <template v-if="order.vehicle.vin">
      <p v-if="order.vehicle.fit_confirmed_at" class="flex items-start gap-2 rounded-lg bg-success-soft p-2 text-success">
        <BadgeCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{{ $t(side === 'buyer' ? 'fit.confirmedBuyer' : 'fit.confirmedSupplier', { date: when(order.vehicle.fit_confirmed_at) }) }}</span>
      </p>
      <p v-else-if="order.status === 'pending_confirmation'" class="flex items-start gap-2 rounded-lg bg-slate-50 p-2 text-slate-600">
        <Clock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{{ $t(side === 'buyer' ? 'fit.waitingBuyer' : 'fit.waitingSupplier') }}</span>
      </p>
    </template>
    <p v-else class="text-xs text-slate-500">{{ $t('fit.noVin') }}</p>
  </section>
</template>
