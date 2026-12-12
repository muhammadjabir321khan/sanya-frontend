<script setup lang="ts">
import type { DeliveryJob, Pagination } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('delivery.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const tab = ref<'open' | 'done'>('open')

const { data, pending } = await useAsyncData(
  () => `deliveries-${auth.company?.id}-${tab.value}`,
  async () => {
    const res = await api<DeliveryJob[]>('/deliveries', { query: { tab: tab.value } })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [tab, () => auth.company?.id] },
)
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('delivery.title') }}</h1>
      <p class="text-slate-600">{{ $t('delivery.intro') }}</p>
    </div>

    <div class="flex gap-2">
      <button
        v-for="k in (['open', 'done'] as const)"
        :key="k"
        type="button"
        class="rounded-full border px-3 py-1 text-sm"
        :class="tab === k ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200'"
        @click="tab = k"
      >
        {{ $t(`delivery.tabs.${k}`) }}
      </button>
    </div>

    <p v-if="data && !data.items.length && !pending" class="card text-sm text-slate-600">{{ $t('delivery.empty') }}</p>

    <ul v-else-if="data" class="space-y-2">
      <li v-for="j in data.items" :key="j.id">
        <NuxtLink :to="`/delivery/${j.id}`" class="card block space-y-2 hover:shadow-sm">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-sm" dir="ltr">{{ j.order.number }}</span>
            <span v-if="j.shipment" class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{{ $t('ship.number', { n: j.shipment.number }) }}</span>
            <span class="rounded-full px-2 py-0.5 text-xs" :class="deliveryStatusClass(j.status)">{{ $t(`delivery.statuses.${j.status}`) }}</span>
            <span v-if="j.is_mine" class="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-700">{{ $t('delivery.mine') }}</span>
            <span v-else-if="!j.driver" class="text-xs text-warning">{{ $t('delivery.unassigned') }}</span>
            <span class="ms-auto text-xs text-slate-500">{{ relativeTime(j.created_at, locale) }}</span>
          </div>
          <div class="grid gap-2 text-sm sm:grid-cols-2">
            <p><span class="text-xs text-slate-500">{{ $t('delivery.pickup') }}</span><br>{{ j.pickup.name }}<span v-if="j.pickup.area" class="text-slate-500"> · {{ $t(`area.${j.pickup.area}`) }}</span></p>
            <p><span class="text-xs text-slate-500">{{ $t('delivery.dropoff') }}</span><br>{{ j.dropoff.name }}<span v-if="j.dropoff.emirate" class="text-slate-500"> · {{ $t(`emirates.${j.dropoff.emirate}`) }}</span></p>
          </div>
          <p class="text-sm" :class="Number(j.order.cash_due) > 0 ? 'font-medium text-warning' : 'text-slate-500'">
            {{ Number(j.order.cash_due) > 0 ? $t('delivery.cashDue', { amount: formatMoney(j.order.cash_due, locale) }) : $t('delivery.noCash') }}
          </p>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
