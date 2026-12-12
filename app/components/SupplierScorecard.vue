<script setup lang="ts">
/**
 * Supplier scorecard (roadmap A3). Every figure comes from orders, quotes and reviews on SaniyaParts
 * over the last `days`; below the minimum sample it says so instead of showing a number.
 */
import { Gauge } from 'lucide-vue-next'
import type { Scorecard, ScoreMetric } from '~/types/api'

const props = defineProps<{ card: Scorecard; own?: boolean }>()
const { t } = useI18n()

function duration(min: number): string {
  if (min < 60) return t('score.minutes', { n: min })
  const h = Math.round(min / 6) / 10
  return t('score.hours', { n: h })
}
const rows = computed(() => {
  const c = props.card
  const pct = (m: ScoreMetric) => (m.value === null ? null : `${m.value}%`)
  return [
    { key: 'response', value: c.response_minutes.value === null ? null : duration(c.response_minutes.value), m: c.response_minutes, good: c.response_minutes.value !== null && c.response_minutes.value <= 60 },
    { key: 'quoteRate', value: pct(c.quote_rate), m: c.quote_rate, good: (c.quote_rate.value ?? 0) >= 70 },
    { key: 'onTime', value: pct(c.on_time_dispatch), m: c.on_time_dispatch, good: (c.on_time_dispatch.value ?? 0) >= 90, hours: c.dispatch_hours },
    { key: 'fulfilment', value: pct(c.fulfilment_rate), m: c.fulfilment_rate, good: (c.fulfilment_rate.value ?? 0) >= 95 },
    { key: 'disputes', value: pct(c.dispute_rate), m: c.dispute_rate, good: c.dispute_rate.value !== null && c.dispute_rate.value <= 2 },
  ]
})
const b = computed(() => props.card.rules?.badges)
</script>

<template>
  <section class="pub-card space-y-4 text-sm">
    <header>
      <h2 class="pub-card-title flex items-center gap-2 text-base"><Gauge class="size-4 text-brand-600" aria-hidden="true" />{{ $t(own ? 'score.ownTitle' : 'score.title') }}</h2>
      <p class="text-xs text-slate-500">{{ $t('score.period', { days: card.days }) }}</p>
    </header>

    <SupplierBadges :badges="card.badges" />

    <dl class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <div v-for="r in rows" :key="r.key" class="rounded-xl border border-slate-200 p-3">
        <dt class="text-xs text-slate-500">{{ $t(`score.${r.key}`, { hours: r.hours }) }}</dt>
        <dd v-if="r.value !== null" class="mt-1 text-lg font-semibold tabular-nums" :class="r.good ? 'text-emerald-700' : 'text-slate-900'" dir="ltr">{{ r.value }}</dd>
        <dd v-else class="mt-1 text-slate-400">{{ $t('score.notEnough') }}</dd>
        <dd class="text-xs text-slate-400">{{ $t(`score.sample.${r.key}`, { n: r.m.sample }) }}</dd>
      </div>
    </dl>

    <div v-if="own && b" class="rounded-xl bg-slate-50 p-3">
      <p class="font-medium text-slate-900">{{ $t('score.howTitle') }}</p>
      <ul class="mt-1 space-y-1 text-slate-600">
        <li><strong>{{ $t('score.badge.fast_responder.name') }}</strong>: {{ $t('score.how.fast_responder', b.fast_responder) }}</li>
        <li><strong>{{ $t('score.badge.reliable.name') }}</strong>: {{ $t('score.how.reliable', { ...b.reliable, hours: card.dispatch_hours }) }}</li>
        <li><strong>{{ $t('score.badge.few_disputes.name') }}</strong>: {{ $t('score.how.few_disputes', b.few_disputes) }}</li>
        <li><strong>{{ $t('score.badge.top_rated.name') }}</strong>: {{ $t('score.how.top_rated', b.top_rated) }}</li>
      </ul>
    </div>
    <p class="text-xs text-slate-500">{{ $t('score.note') }}</p>
  </section>
</template>
