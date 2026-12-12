<script setup lang="ts">
import { Gift } from 'lucide-vue-next'
import type { RewardKey, RewardsState } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

// Loyalty points (roadmap B5): earned on completed orders and reviews, spent on the platform's
// own services (a waived delivery fee, a week of priority matching). No cash, no supplier money.
definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('rewards.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const companyKey = computed(() => auth.company?.id)

const { data: state, refresh } = await useAsyncData(
  () => `rewards-${companyKey.value}`,
  async () => (await api<RewardsState>('/rewards')).data,
  { watch: [companyKey] },
)

const busy = ref<RewardKey | null>(null)
const message = ref('')
const error = ref<ApiError | null>(null)

async function redeem(key: RewardKey, points: number) {
  if (!confirm(t('rewards.confirm', { reward: t(`rewards.item.${key}.name`), points }))) return
  busy.value = key
  message.value = ''
  error.value = null
  try {
    message.value = (await api('/rewards/redeem', { method: 'POST', body: { reward: key } })).message
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = null
  }
}

const day = (d: string | null) => formatDay(d, locale.value)
const per = (rate: number | null) => (rate ? Math.round(1 / rate) : null)
const statusClass: Record<string, string> = {
  available: 'bg-success-soft text-success', active: 'bg-success-soft text-success', scheduled: 'bg-info-soft text-info',
  used: 'bg-slate-200 text-slate-600', expired: 'bg-slate-200 text-slate-600',
}
</script>

<template>
  <div v-if="state" class="mx-auto max-w-5xl space-y-6">
    <div>
      <h1 class="text-2xl font-semibold">{{ $t('rewards.title') }}</h1>
      <p class="mt-1 max-w-3xl text-sm text-slate-600">{{ $t('rewards.intro') }}</p>
    </div>

    <p v-if="!state.enabled" class="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">{{ $t('rewards.off') }}</p>
    <p v-if="message" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ message }}</p>
    <p v-if="error" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{{ error.first('reward') ?? error.message }}</p>

    <section class="card flex flex-wrap items-center justify-between gap-6">
      <div class="flex items-center gap-4">
        <span class="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-700"><Gift class="size-6" aria-hidden="true" /></span>
        <div>
          <p class="text-sm text-slate-500">{{ $t('rewards.balance') }}</p>
          <p class="text-3xl font-semibold tabular-nums" data-testid="reward-balance">{{ state.balance }}</p>
        </div>
      </div>
      <ul class="space-y-1 text-sm text-slate-600">
        <li v-if="state.earning.buyer_per_aed">{{ $t('rewards.earnBuyer', { aed: per(state.earning.buyer_per_aed) }) }}</li>
        <li v-if="state.earning.review">{{ $t('rewards.earnReview', { points: state.earning.review }) }}</li>
        <li v-if="state.earning.seller_per_aed">{{ $t('rewards.earnSeller', { aed: per(state.earning.seller_per_aed) }) }}</li>
        <li class="text-xs text-slate-500">{{ $t('rewards.takenBack') }}</li>
      </ul>
    </section>

    <section class="grid gap-4 md:grid-cols-2">
      <article v-for="r in state.catalogue" :key="r.key" class="card flex flex-col gap-3">
        <div class="flex items-start justify-between gap-3">
          <h2 class="text-lg font-semibold">{{ $t(`rewards.item.${r.key}.name`) }}</h2>
          <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-medium tabular-nums">{{ $t('rewards.points', { n: r.points }) }}</span>
        </div>
        <p class="flex-1 text-sm text-slate-600">{{ $t(`rewards.item.${r.key}.help`, { days: r.days }) }}</p>
        <div>
          <button type="button" class="btn-primary" :disabled="!state.enabled || !r.allowed || !r.affordable || busy === r.key" @click="redeem(r.key, r.points)">
            {{ $t('rewards.redeem') }}
          </button>
          <p v-if="!r.allowed" class="mt-1 text-xs text-slate-500">{{ $t('rewards.notAllowed') }}</p>
          <p v-else-if="!r.affordable" class="mt-1 text-xs text-slate-500">{{ $t('rewards.needMore', { n: r.points - state.balance }) }}</p>
        </div>
      </article>
    </section>

    <section v-if="state.grants.length" class="card space-y-3">
      <h2 class="text-lg font-semibold">{{ $t('rewards.yours') }}</h2>
      <ul class="divide-y divide-slate-100">
        <li v-for="g in state.grants" :key="g.id" class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span>
            <span class="font-medium">{{ $t(`rewards.item.${g.reward}.name`) }}</span>
            <span v-if="g.order" class="text-slate-500"> · <NuxtLink :to="`/garage/orders/${g.order.id}`" class="hover:underline">{{ g.order.number }}</NuxtLink></span>
            <span v-else-if="g.status === 'available'" class="text-slate-500"> · {{ $t('rewards.useBy', { date: day(g.ends_at) }) }}</span>
            <span v-else-if="g.status === 'active' || g.status === 'scheduled'" class="text-slate-500"> · {{ $t('rewards.runs', { from: day(g.starts_at), to: day(g.ends_at) }) }}</span>
          </span>
          <span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass[g.status]">{{ $t(`rewards.status.${g.status}`) }}</span>
        </li>
      </ul>
    </section>

    <section class="card space-y-3">
      <h2 class="text-lg font-semibold">{{ $t('rewards.history') }}</h2>
      <p v-if="!state.history.length" class="text-sm text-slate-500">{{ $t('rewards.noHistory') }}</p>
      <ul v-else class="divide-y divide-slate-100">
        <li v-for="(h, i) in state.history" :key="i" class="flex items-center justify-between gap-3 py-2 text-sm">
          <span>{{ h.note ?? $t(`rewards.kind.${h.kind}`) }} <span class="text-xs text-slate-500">· {{ day(h.created_at) }}</span></span>
          <span class="font-medium tabular-nums" :class="h.points < 0 ? 'text-danger' : 'text-success'" dir="ltr">{{ h.points > 0 ? '+' : '' }}{{ h.points }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
