<script setup lang="ts">
import { AlertTriangle, ArrowUpRight, Eye, Hash, Inbox, Lightbulb, MoveRight, PackagePlus, Search, ShieldCheck, Tags, TrendingDown, TrendingUp } from 'lucide-vue-next'
import type { DemandInsights, DemandTrendStats, DemandTrends, PricePosition } from '~/types/api'

/*
 * Demand insights: what garages searched for and could not find, the requests in this supplier's
 * categories it did not quote, and where its prices sit against other suppliers' live offers.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('insights.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()

const days = ref<'7' | '30' | '90'>('30')
const { data, pending, error } = await useAsyncData(
  () => `insights-${auth.company?.id}-${days.value}`,
  async () => (await api<DemandInsights>('/supplier/insights', { query: { days: Number(days.value) } })).data,
  { watch: [days] },
)

// Weekly trends always cover the last 12 weeks, whatever period is picked above.
const { data: trends } = await useAsyncData(
  () => `insight-trends-${auth.company?.id}`,
  async () => (await api<DemandTrends>('/supplier/insights/trends')).data,
)
const trendIcon = { rising: TrendingUp, falling: TrendingDown, steady: MoveRight } as const
const trendTone = { rising: 'bg-accent/10 text-accent', falling: 'bg-slate-100 text-slate-700', steady: 'bg-slate-100 text-slate-600' } as const
const trendText = (s: DemandTrendStats) => (s.change !== null && s.trend !== 'steady'
  ? t(`insights.trends.${s.trend}Pct`, { n: Math.abs(s.change) })
  : t(`insights.trends.${s.trend}`))

const periods = computed(() => (['7', '30', '90'] as const).map((d) => ({ value: d, label: t('insights.days', { n: d }) })))
const maxSearches = computed(() => Math.max(1, ...(data.value?.unmet_searches.map((s) => s.searches) ?? [1])))
const money = (v: string | number) => formatMoney(v, locale.value)
const ago = (iso: string) => messageTime(iso, locale.value, t)
const newListing = (title: string, oem?: string | null, category?: string | null) => ({
  path: '/supplier/inventory/new',
  query: { title, ...(oem ? { oem } : {}), ...(category ? { category } : {}) },
})

// Price range bar: the market from cheapest to dearest, with the median and this supplier's price.
function bar(p: PricePosition) {
  const lo = Math.min(Number(p.market_min), Number(p.your_price))
  const hi = Math.max(Number(p.market_max), Number(p.your_price))
  const at = (v: string) => (hi === lo ? 50 : ((Number(v) - lo) / (hi - lo)) * 100)
  return { min: at(p.market_min), max: at(p.market_max), median: at(p.market_median), you: at(p.your_price) }
}
const positionTone: Record<PricePosition['position'], string> = {
  lowest: 'bg-success-soft text-success',
  below_median: 'bg-success-soft text-success',
  above_median: 'bg-warning-soft text-warning',
  highest: 'bg-danger-soft text-danger',
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <PageHeader :title="$t('insights.title')" :description="$t('insights.intro')" />
      <SegmentedTabs v-model="days" :tabs="periods" :label="$t('insights.period')" />
    </div>

    <p v-if="error" class="card text-sm text-danger">{{ toApiError(error).message }}</p>

    <template v-if="data">
      <section class="grid grid-cols-2 gap-3 md:grid-cols-4" :class="{ 'opacity-60': pending }">
        <StatTile :label="$t('insights.s.unmet')" :value="String(data.summary.unmet_searches)" :hint="$t('insights.s.unmetHint', { n: data.summary.unmet_in_your_categories })" />
        <StatTile :label="$t('insights.s.requests')" :value="String(data.summary.requests_for_you)" :hint="$t('insights.s.requestsHint', { n: data.summary.sent_to_you })" />
        <StatTile :label="$t('insights.s.quoted')" :value="String(data.summary.quoted)" :hint="$t('insights.s.quotedHint', { n: data.summary.won })" />
        <StatTile :label="$t('insights.s.winRate')" :value="data.summary.win_rate === null ? '–' : `${data.summary.win_rate}%`" />
      </section>

      <!-- Weekly trends and forecast -->
      <section v-if="trends" class="card space-y-4" data-testid="demand-trends">
        <div class="flex flex-wrap items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><TrendingUp class="size-5" aria-hidden="true" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold">{{ $t('insights.trends.title') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('insights.trends.text') }}</p>
          </div>
          <p class="flex items-center gap-3 text-xs text-slate-500">
            <span class="inline-flex items-center gap-1.5"><span class="inline-block size-2.5 rounded-sm bg-[#257de0]" aria-hidden="true" />{{ $t('insights.trends.legendPast') }}</span>
            <span class="inline-flex items-center gap-1.5"><span class="legend-forecast inline-block size-2.5 rounded-sm" aria-hidden="true" />{{ $t('insights.trends.legendAhead') }}</span>
          </p>
        </div>

        <EmptyState v-if="!trends.categories.length" :icon="TrendingUp" :title="$t('insights.trends.empty')" :description="$t('insights.missed.noCategories')" />
        <ul v-else class="grid gap-3 md:grid-cols-2">
          <li v-for="c in trends.categories" :key="c.slug" class="rounded-lg border border-slate-200 p-4">
            <div class="flex items-start justify-between gap-3">
              <h3 class="font-medium">{{ c.name }}</h3>
              <span class="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium" :class="trendTone[c.trend]">
                <component :is="trendIcon[c.trend]" class="size-3.5 rtl:-scale-x-100" aria-hidden="true" />{{ trendText(c) }}
              </span>
            </div>
            <DemandSparkline class="mt-3" :label="c.name" :weeks="trends.weeks" :series="c.series" :forecast="c.forecast" />
            <p class="mt-2 flex flex-wrap justify-between gap-x-4 text-xs text-slate-500">
              <span>{{ $t('insights.trends.recent', { n: c.recent }, c.recent) }}</span>
              <span class="font-medium text-slate-700">{{ $t('insights.trends.next', { n: c.forecast_total }, c.forecast_total) }}</span>
            </p>
          </li>
        </ul>

        <div class="space-y-2 pt-2">
          <h3 class="text-sm font-semibold">{{ $t('insights.trends.numbersTitle') }}</h3>
          <p v-if="!trends.part_numbers.length" class="text-sm text-slate-500">{{ $t('insights.trends.numbersEmpty') }}</p>
          <div v-else class="overflow-x-auto">
            <table class="dt dt-compact min-w-[760px]">
              <thead>
                <tr>
                  <th class="text-start">{{ $t('insights.col.part') }}</th>
                  <th class="w-40 text-start">{{ $t('insights.trends.col.weeks') }}</th>
                  <th class="text-start">{{ $t('insights.trends.col.trend') }}</th>
                  <th class="text-end">{{ $t('insights.trends.col.next') }}</th>
                  <th class="text-end">{{ $t('insights.trends.col.stock') }}</th>
                  <th class="text-end"><span class="sr-only">{{ $t('insights.col.action') }}</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in trends.part_numbers" :key="p.number">
                  <td>
                    <p class="font-mono font-medium" dir="ltr">{{ p.number }}</p>
                    <p class="text-xs text-slate-500">
                      <template v-if="p.name">{{ p.name }} · </template><template v-if="p.category">{{ p.category.name }} · </template>{{ $t('insights.trends.signals', { s: p.searches, r: p.requests }) }}
                    </p>
                  </td>
                  <td><DemandSparkline :label="p.number" :weeks="trends.weeks" :series="p.series" :forecast="p.forecast" :height="32" /></td>
                  <td>
                    <span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium" :class="trendTone[p.trend]">
                      <component :is="trendIcon[p.trend]" class="size-3.5 rtl:-scale-x-100" aria-hidden="true" />{{ trendText(p) }}
                    </span>
                  </td>
                  <td class="text-end tabular-nums">~{{ p.forecast_total }}</td>
                  <td class="text-end tabular-nums">
                    <template v-if="p.your_stock === null"><span class="text-slate-400">{{ $t('insights.trends.notListed') }}</span></template>
                    <template v-else>
                      {{ p.your_stock }}
                      <span v-if="p.short" class="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-medium text-warning">
                        <AlertTriangle class="size-3.5" aria-hidden="true" />{{ $t('insights.trends.short') }}
                      </span>
                    </template>
                  </td>
                  <td class="text-end">
                    <NuxtLink v-if="p.your_listing" :to="`/supplier/inventory/${p.your_listing.id}`" class="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-accent hover:underline">
                      <Eye class="size-4" aria-hidden="true" />{{ $t('insights.trends.view') }}
                    </NuxtLink>
                    <NuxtLink v-else :to="newListing(p.name ?? '', p.number, p.category?.slug)" class="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-accent hover:underline">
                      <PackagePlus class="size-4" aria-hidden="true" />{{ $t('insights.listIt') }}
                    </NuxtLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p class="text-xs text-slate-500">{{ $t('insights.trends.method') }}</p>
      </section>

      <!-- Searched for, not found -->
      <section class="card space-y-4" :aria-busy="pending">
        <div class="flex flex-wrap items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Search class="size-5" aria-hidden="true" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold">{{ $t('insights.unmet.title') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('insights.unmet.text') }}</p>
          </div>
        </div>
        <EmptyState v-if="!data.unmet_searches.length" :icon="Lightbulb" :title="$t('insights.unmet.empty')" :description="$t('insights.unmet.emptyHint')" />
        <ul v-else class="divide-y divide-slate-100">
          <li v-for="s in data.unmet_searches" :key="s.term" class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div class="min-w-56 flex-1">
              <p class="flex flex-wrap items-center gap-2">
                <Hash v-if="s.kind === 'number'" class="size-4 text-slate-400" aria-hidden="true" />
                <span class="font-medium" :class="s.kind === 'number' && 'font-mono'" dir="auto">{{ s.term }}</span>
                <span v-if="s.in_your_categories" class="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">{{ $t('insights.yourCategory') }}</span>
              </p>
              <p class="mt-0.5 text-xs text-slate-500">
                <template v-if="s.category">{{ s.category.name }} · </template>{{ $t('insights.lastSearched', { when: ago(s.last_at) }) }}
              </p>
            </div>
            <div class="w-44">
              <div class="flex items-baseline justify-between text-xs text-slate-500">
                <span>{{ $t('insights.searches', { n: s.searches }, s.searches) }}</span>
                <span v-if="s.by_buyers">{{ $t('insights.byBuyers', { n: s.by_buyers }) }}</span>
              </div>
              <div class="mt-1 h-1.5 rounded-full bg-slate-100"><div class="h-full rounded-full bg-accent" :style="{ width: `${(s.searches / maxSearches) * 100}%` }" /></div>
            </div>
            <NuxtLink v-if="s.your_listing" :to="`/supplier/inventory/${s.your_listing.id}`" class="btn-secondary h-9 text-sm">
              <Eye class="size-4" aria-hidden="true" />{{ $t('insights.makeVisible') }}
            </NuxtLink>
            <NuxtLink v-else :to="newListing(s.kind === 'number' ? '' : s.term, s.kind === 'number' ? s.term : null, s.category?.slug)" class="btn-secondary h-9 text-sm">
              <PackagePlus class="size-4" aria-hidden="true" />{{ $t('insights.listIt') }}
            </NuxtLink>
          </li>
        </ul>
      </section>

      <!-- Requests not quoted -->
      <section class="card space-y-4" :aria-busy="pending">
        <div class="flex flex-wrap items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Inbox class="size-5" aria-hidden="true" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold">{{ $t('insights.missed.title') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('insights.missed.text') }}</p>
          </div>
          <NuxtLink to="/supplier/rfqs" class="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">{{ $t('insights.missed.inbox') }}<ArrowUpRight class="size-4 rtl:-scale-x-100" aria-hidden="true" /></NuxtLink>
        </div>
        <EmptyState v-if="!data.missed_requests.length" :icon="Inbox" :title="$t('insights.missed.empty')" :description="data.categories.length ? $t('insights.missed.emptyHint') : $t('insights.missed.noCategories')" />
        <div v-else class="overflow-x-auto">
          <table class="dt dt-compact min-w-[640px]">
            <thead>
              <tr>
                <th class="text-start">{{ $t('insights.col.part') }}</th>
                <th class="text-end">{{ $t('insights.col.requests') }}</th>
                <th class="text-end">{{ $t('insights.col.quantity') }}</th>
                <th class="text-end">{{ $t('insights.col.quotedByOthers') }}</th>
                <th class="text-end"><span class="sr-only">{{ $t('insights.col.action') }}</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in data.missed_requests" :key="`${r.name}-${r.oem_number}`">
                <td>
                  <p class="flex flex-wrap items-center gap-2 font-medium">
                    {{ r.name }}
                    <span v-if="r.in_your_categories" class="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">{{ $t('insights.yourCategory') }}</span>
                  </p>
                  <p class="text-xs text-slate-500">
                    <span v-if="r.oem_number" class="font-mono" dir="ltr">{{ r.oem_number }} · </span>
                    <template v-if="r.category">{{ r.category.name }} · </template>
                    <template v-if="r.sent_to_you">{{ $t('insights.sentToYou', { n: r.sent_to_you }, r.sent_to_you) }} · </template>{{ ago(r.last_at) }}
                  </p>
                </td>
                <td class="text-end tabular-nums">{{ r.requests }}</td>
                <td class="text-end tabular-nums">{{ r.quantity }}</td>
                <td class="text-end tabular-nums">{{ r.quoted_by_others }}</td>
                <td class="text-end">
                  <NuxtLink :to="newListing(r.name, r.oem_number, r.category?.slug)" class="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                    <PackagePlus class="size-4" aria-hidden="true" />{{ $t('insights.listIt') }}
                  </NuxtLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Price position -->
      <section class="card space-y-4" :aria-busy="pending">
        <div class="flex flex-wrap items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Tags class="size-5" aria-hidden="true" /></span>
          <div class="min-w-0 flex-1">
            <h2 class="font-semibold">{{ $t('insights.price.title') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('insights.price.text') }}</p>
          </div>
        </div>
        <EmptyState v-if="!data.price_position.length" :icon="Tags" :title="$t('insights.price.empty')" :description="$t('insights.price.emptyHint')" />
        <ul v-else class="divide-y divide-slate-100">
          <li v-for="p in data.price_position" :key="p.id" class="grid items-center gap-x-6 gap-y-3 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_auto]">
            <div class="min-w-0">
              <NuxtLink :to="`/supplier/inventory/${p.id}`" class="block truncate font-medium hover:underline">{{ p.title }}</NuxtLink>
              <p class="text-xs text-slate-500"><span class="font-mono" dir="ltr">{{ p.oem_number }}</span> · {{ $t('insights.price.rivals', { n: p.suppliers }) }}</p>
            </div>
            <div>
              <div class="relative h-8" dir="ltr" :aria-label="$t('insights.price.rangeLabel', { min: money(p.market_min), median: money(p.market_median), max: money(p.market_max), you: money(p.your_price) })" role="img">
                <div class="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-slate-100" />
                <div class="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-slate-300" :style="{ left: `${bar(p).min}%`, width: `${bar(p).max - bar(p).min}%` }" />
                <div class="absolute top-1/2 h-3.5 w-0.5 -translate-y-1/2 rounded-full bg-slate-500" :style="{ left: `${bar(p).median}%` }" />
                <div class="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-white" :style="{ left: `${bar(p).you}%` }" />
              </div>
              <div class="flex justify-between text-[11px] text-slate-500 tabular-nums" dir="ltr">
                <span>{{ money(p.market_min) }}</span>
                <span>{{ $t('insights.price.median') }} {{ money(p.market_median) }}</span>
                <span>{{ money(p.market_max) }}</span>
              </div>
            </div>
            <div class="flex items-center gap-3 md:justify-end">
              <span class="text-end">
                <span class="block font-semibold tabular-nums" dir="ltr">{{ money(p.your_price) }}</span>
                <span class="rounded-full px-2 py-0.5 text-[11px] font-medium" :class="positionTone[p.position]">{{ $t(`insights.price.pos.${p.position}`) }}</span>
              </span>
            </div>
          </li>
        </ul>
      </section>

      <p class="flex items-start gap-2 text-xs text-slate-500">
        <ShieldCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ $t('insights.privacy') }}
      </p>
    </template>
  </div>
</template>

<style scoped>
.legend-forecast {
  background: repeating-linear-gradient(135deg, rgb(37 125 224 / 0.55) 0 2px, rgb(37 125 224 / 0.15) 2px 5px);
  box-shadow: inset 0 0 0 1px rgb(37 125 224 / 0.55);
}
</style>
