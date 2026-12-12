<script setup lang="ts">
import { ArrowUpRight, BadgeCheck, MapPin, Star } from 'lucide-vue-next'
import type { MarketListing } from '~/types/api'

/*
 * Product card: photo (or an illustration of the part type), price, stock, supplier and rating.
 * The main link covers the product details; "Request a quote" is a separate link underneath
 * that opens a request for quotation prefilled with the part name and number.
 */
const props = defineProps<{ listing: MarketListing; compact?: boolean }>()
// The deepest quantity price, and the offer's saving in percent.
const bestTier = computed(() => props.listing.tiers?.filter((x) => Number(x.price) < Number(props.listing.price)).at(-1) ?? null)
const discount = computed(() => Math.round((1 - Number(props.listing.price) / Number(props.listing.list_price)) * 100))
const { locale } = useI18n()
const rfqLink = computed(() => ({
  path: '/garage/rfqs/new',
  query: { name: props.listing.title, ...(props.listing.oem_number ? { oem: props.listing.oem_number } : {}) },
}))
</script>

<template>
  <article class="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white transition duration-300 hover:border-slate-300 hover:shadow-[0_24px_48px_-28px_rgb(11_22_40/0.35)]">
    <NuxtLink :to="`/products/${listing.id}`" class="flex flex-1 flex-col focus-visible:outline-offset-[-2px]">
      <div class="relative m-1.5 aspect-[4/3] overflow-hidden rounded-xl bg-[#f4f5f7]">
        <img v-if="listing.thumb_url" :src="listing.thumb_url" :alt="listing.title" class="size-full object-cover transition duration-500 group-hover:scale-[1.03]" loading="lazy">
        <PartArt v-else :kind="listing.category?.slug" class="absolute inset-0 m-auto h-[62%] w-[62%] transition duration-500 group-hover:scale-[1.04]" />
        <span class="absolute start-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-900/5 backdrop-blur">
          <span class="size-1.5 rounded-full" :class="conditionDot(listing.condition)" aria-hidden="true" />{{ $t(`condition.${listing.condition}`) }}
        </span>
        <span v-if="listing.on_sale" class="absolute end-2.5 top-2.5 rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">−{{ discount }}%</span>
        <span v-else-if="listing.stock_state === 'low'" class="absolute end-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-warning ring-1 ring-slate-900/5 backdrop-blur">{{ $t('market.lowStock') }}</span>
      </div>

      <div class="flex flex-1 flex-col px-4 pt-3 pb-4">
        <p v-if="listing.brand" class="mb-1 text-[11px] font-medium tracking-[0.08em] text-slate-400 uppercase">{{ listing.brand.name }}</p>
        <h3 class="line-clamp-2 text-[15px] leading-snug font-medium text-ink">{{ listing.title }}</h3>
        <p v-if="listing.oem_number" class="mt-1 font-mono text-[11px] text-slate-400" dir="ltr">{{ listing.oem_number }}</p>

        <p class="mt-auto flex flex-wrap items-baseline gap-x-2 pt-4">
          <span class="text-lg font-semibold tracking-tight text-ink tabular-nums" dir="ltr">{{ formatMoney(listing.price, locale) }}</span>
          <s v-if="listing.on_sale" class="text-xs text-slate-400 tabular-nums" dir="ltr">{{ formatMoney(listing.list_price, locale) }}</s>
        </p>
        <p class="text-[11px] text-slate-400">{{ $t('home.card.inclVat') }}</p>
        <p v-if="bestTier" class="mt-1.5 w-fit rounded-md bg-success-soft px-1.5 py-0.5 text-[11px] font-medium text-success">{{ $t('deals.tierHint', { n: bestTier.min_quantity, price: formatMoney(bestTier.price, locale) }) }}</p>

        <div class="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs">
          <BadgeCheck v-if="listing.supplier.verified" class="size-3.5 shrink-0 text-brand-600" :aria-label="$t('market.verified')" />
          <span class="truncate text-slate-700">{{ listing.supplier.name }}</span>
          <span v-if="listing.supplier.rating_count" class="ms-auto inline-flex shrink-0 items-center gap-0.5 text-slate-600">
            <Star class="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />{{ Number(listing.supplier.rating).toFixed(1) }}
          </span>
        </div>
        <p class="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-400">
          <MapPin class="size-3" aria-hidden="true" />
          <template v-if="listing.supplier.area">{{ $t(`area.${listing.supplier.area}`) }}, </template>{{ $t('home.card.uae') }}
        </p>
      </div>
    </NuxtLink>
    <div v-if="!compact" class="px-4 pb-4">
      <NuxtLink :to="rfqLink" class="group/q inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition hover:text-brand-700">
        {{ $t('home.card.requestQuote') }}<ArrowUpRight class="size-3.5 transition group-hover/q:-translate-y-px group-hover/q:translate-x-px rtl:-scale-x-100" aria-hidden="true" />
      </NuxtLink>
    </div>
  </article>
</template>
