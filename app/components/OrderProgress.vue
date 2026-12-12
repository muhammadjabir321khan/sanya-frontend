<script setup lang="ts">
import type { Order } from '~/types/api'

/** Steps along the order's path plus the dated history. */
const props = defineProps<{ order: Order }>()
const { locale } = useI18n()
const steps = computed(() => orderSteps(props.order.delivery_method))
const reached = computed(() => new Set((props.order.history ?? []).map((h) => h.to)))
const current = computed(() => {
  const s = props.order.status
  // Processing sits between confirmed and ready/dispatched; show it as "confirmed" on the bar.
  const idx = steps.value.indexOf(s === 'processing' ? 'confirmed' : s === 'ready_for_pickup' && props.order.delivery_method === 'delivery' ? 'confirmed' : s)
  return idx
})
</script>

<template>
  <section class="card space-y-4">
    <ol v-if="order.status !== 'cancelled'" class="flex items-start gap-1 overflow-x-auto text-center text-xs">
      <li v-for="(s, i) in steps" :key="s" class="flex min-w-16 flex-1 flex-col items-center gap-1">
        <span
          class="flex size-7 items-center justify-center rounded-full border-2 text-[11px] font-semibold"
          :class="i <= current || reached.has(s) ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-surface text-slate-400'"
        >{{ i + 1 }}</span>
        <span :class="i === current ? 'font-medium text-brand-700' : 'text-slate-500'">{{ $t(`order.statuses.${s}`) }}</span>
      </li>
    </ol>
    <div>
      <h2 class="mb-2 text-sm font-semibold">{{ $t('order.history') }}</h2>
      <ol class="space-y-2 border-s-2 border-slate-200 ps-4 text-sm">
        <li v-for="(h, i) in [...(order.history ?? [])].reverse()" :key="i">
          <span class="font-medium">{{ $t(`order.statuses.${h.to}`) }}</span>
          <span class="text-xs text-slate-500"> · {{ formatDate(h.at, locale) }}</span>
          <p v-if="h.note" class="text-xs text-slate-600">{{ h.note }}</p>
        </li>
      </ol>
    </div>
  </section>
</template>
