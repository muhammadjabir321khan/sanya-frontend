<script setup lang="ts">
import { BadgeCheck, ChevronRight, ImageOff, MapPin, PackageCheck, RotateCcw, ShieldCheck } from 'lucide-vue-next'
import type { MarketListing } from '~/types/api'

const route = useRoute()
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()

const { data, error } = await useAsyncData(`product-${route.params.id}`, async () => {
  const res = await api<MarketListing>(`/marketplace/listings/${route.params.id}`, { company: false })
  return { listing: res.data, otherOffers: Number(res.meta.other_offers ?? 0), groupDeal: (res.meta.group_deal ?? null) as { id: string; price: number; deadline: string } | null }
})
if (error.value || !data.value) throw createError({ statusCode: 404, statusMessage: t('market.notFound'), fatal: true })

const listing = computed(() => data.value!.listing)

// Shown again under "Recently viewed" on the home page (this browser only).
const recent = useRecentlyViewed()
onMounted(() => recent.remember(listing.value))
const active = ref(0)
// Quantity prices that are still a saving on today's price (an offer can beat them).
const tiers = computed(() => (listing.value.tiers ?? []).filter((x) => Number(x.price) < Number(listing.value.price)))
const image = computed(() => listing.value.images?.[active.value] ?? null)
const supplierFitments = computed(() => listing.value.fitments?.filter((f) => f.source === 'supplier') ?? [])
const catalogueFitments = computed(() => listing.value.fitments?.filter((f) => f.source === 'catalogue') ?? [])

useSeoMeta({
  title: () => [listing.value.title, listing.value.oem_number].filter(Boolean).join(' – '),
  description: () => t('market.detailMeta', { title: listing.value.title, supplier: listing.value.supplier.name, price: formatMoney(listing.value.price, locale.value) }),
  ogImage: () => listing.value.images?.[0]?.url,
})
</script>

<template>
  <div v-if="data" class="mx-auto max-w-7xl px-4 py-8 sm:px-6">
    <nav class="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-slate-500" :aria-label="$t('market.title')">
      <NuxtLink to="/products" class="hover:text-slate-900">{{ $t('market.title') }}</NuxtLink>
      <template v-if="listing.category">
        <ChevronRight class="size-3.5 rtl:rotate-180" aria-hidden="true" />
        <NuxtLink :to="{ path: '/products', query: { category: listing.category.slug } }" class="hover:text-slate-900">{{ listing.category.name }}</NuxtLink>
      </template>
    </nav>

    <div class="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <div class="overflow-hidden rounded-3xl bg-[#f4f5f7]">
          <img v-if="image" :src="image.url" :alt="listing.title" :width="image.width" :height="image.height" class="aspect-[4/3] w-full object-contain">
          <div v-else class="relative aspect-[4/3]">
            <PartArt :kind="listing.category?.slug" class="absolute inset-0 m-auto h-[56%] w-[56%]" />
            <span class="absolute start-4 bottom-4 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-xs text-slate-500 ring-1 ring-slate-900/5"><ImageOff class="size-3.5" aria-hidden="true" />{{ $t('market.noPhoto') }}</span>
          </div>
        </div>
        <div v-if="(listing.images?.length ?? 0) > 1" class="mt-3 flex gap-2 overflow-x-auto">
          <button v-for="(img, i) in listing.images" :key="img.id" type="button" class="shrink-0 overflow-hidden rounded-xl border-2 bg-white" :class="i === active ? 'border-brand-600' : 'border-transparent'" :aria-label="$t('market.photo', { n: i + 1 })" @click="active = i">
            <img :src="img.thumb_url" alt="" class="size-16 object-cover">
          </button>
        </div>
      </div>

      <div class="space-y-5">
        <div>
          <div class="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <span v-if="listing.brand" class="font-medium tracking-[0.1em] text-slate-400 uppercase">{{ listing.brand.name }}</span>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200"><span class="size-1.5 rounded-full" :class="conditionDot(listing.condition)" aria-hidden="true" />{{ $t(`condition.${listing.condition}`) }}</span>
          </div>
          <h1 class="text-3xl leading-tight font-semibold tracking-[-0.025em] text-ink">{{ listing.title }}</h1>
          <p v-if="listing.oem_number" class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span class="font-mono text-slate-400" dir="ltr">{{ listing.oem_number }}</span>
            <NuxtLink :to="{ path: '/cross-reference', query: { number: listing.oem_number } }" class="text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-ink hover:decoration-slate-500">{{ $t('xref.compareShort') }}</NuxtLink>
          </p>
        </div>

        <div class="flex flex-wrap items-end gap-x-3 gap-y-1 border-t border-slate-100 pt-5">
          <p class="text-[2.4rem] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums" dir="ltr">{{ formatMoney(listing.price, locale) }}</p>
          <s v-if="listing.on_sale" class="text-lg text-slate-400 tabular-nums" dir="ltr">{{ formatMoney(listing.list_price, locale) }}</s>
          <p class="pb-0.5 text-xs text-slate-400">{{ $t('market.vatIncluded') }}</p>
        </div>
        <p v-if="listing.on_sale && listing.sale_ends_at" class="inline-flex w-fit items-center gap-2 rounded-full bg-ink px-3 py-1 text-xs font-medium text-white">
          {{ $t('deals.offerEnds', { date: new Date(listing.sale_ends_at).toLocaleDateString(locale === 'ar' ? 'ar-AE' : 'en-AE', { day: 'numeric', month: 'long' }) }) }}
        </p>
        <section v-if="tiers.length" class="rounded-2xl border border-slate-200/80 bg-white p-4">
          <h2 class="text-sm font-medium text-ink">{{ $t('deals.tiersTitle') }}</h2>
          <table class="mt-2 w-full text-sm">
            <tbody class="divide-y divide-slate-100">
              <tr>
                <td class="py-1.5 text-slate-600">{{ $t('deals.qtyFrom', { n: 1 }) }}</td>
                <td class="py-1.5 text-end font-medium tabular-nums" dir="ltr">{{ formatMoney(listing.price, locale) }}</td>
              </tr>
              <tr v-for="tier in tiers" :key="tier.min_quantity">
                <td class="py-1.5 text-slate-600">{{ $t('deals.qtyFrom', { n: tier.min_quantity }) }}</td>
                <td class="py-1.5 text-end font-medium text-success tabular-nums" dir="ltr">{{ formatMoney(tier.price, locale) }} <span class="text-xs font-normal text-slate-500">{{ $t('deals.each') }}</span></td>
              </tr>
            </tbody>
          </table>
          <p class="mt-2 text-xs text-slate-400">{{ $t('deals.tiersNote') }}</p>
        </section>

        <ul class="grid divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-sm sm:grid-cols-3 sm:divide-x max-sm:divide-y rtl:sm:divide-x-reverse">
          <li class="flex items-center gap-2 px-4 py-3" :class="listing.stock_state === 'low' ? 'text-warning' : 'text-success'">
            <PackageCheck class="size-4 shrink-0" aria-hidden="true" />{{ listing.stock_state === 'low' ? $t('market.lowStock') : $t('market.inStock') }}
          </li>
          <li class="flex items-center gap-2 px-4 py-3 text-slate-600">
            <ShieldCheck class="size-4 shrink-0 text-slate-400" aria-hidden="true" />{{ $t('market.warranty', { n: listing.warranty_days ?? 0 }, listing.warranty_days ?? 0) }}
          </li>
          <li class="flex items-center gap-2 px-4 py-3 text-slate-600">
            <RotateCcw class="size-4 shrink-0 text-slate-400" aria-hidden="true" />{{ listing.return_days ? $t('market.returns', { n: listing.return_days }, listing.return_days) : $t('market.noReturns') }}
          </li>
        </ul>

        <AddToCart :listing-id="listing.id" />
        <div class="grid gap-2 sm:grid-cols-2">
          <MessageButton
            v-if="!auth.isLoggedIn || auth.company?.capabilities.can_buy"
            about="listing"
            :id="listing.id"
            :label="listing.title"
            :to="listing.supplier.name"
            class="w-full"
          />
          <SaveToList :listing-id="listing.id" />
        </div>

        <NuxtLink :to="`/suppliers/${listing.supplier.slug}`" class="pub-card group flex items-center gap-4 transition hover:border-slate-300">
          <span class="grid size-12 shrink-0 place-items-center rounded-full bg-[#f4f5f7] text-sm font-semibold tracking-wide text-ink ring-1 ring-slate-200">{{ listing.supplier.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() }}</span>
          <span class="min-w-0 flex-1">
            <span class="block text-xs text-slate-500">{{ $t('market.soldBy') }}</span>
            <span class="flex items-center gap-1.5 font-medium text-ink">
              <span class="truncate">{{ listing.supplier.name }}</span>
              <BadgeCheck v-if="listing.supplier.verified" class="size-4 shrink-0 text-brand-600" :aria-label="$t('market.verified')" />
            </span>
            <span v-if="listing.supplier.rating_count" class="flex items-center gap-1 text-sm text-slate-600">
              <StarRating :value="listing.supplier.rating" /> <span dir="ltr">{{ Number(listing.supplier.rating).toFixed(1) }}</span> · {{ $t('review.count', listing.supplier.rating_count) }}
            </span>
            <span v-if="listing.supplier.area" class="flex items-center gap-1 text-sm text-slate-500"><MapPin class="size-3.5" aria-hidden="true" />{{ $t(`area.${listing.supplier.area}`) }}<template v-if="listing.supplier.emirate">, {{ $t(`emirates.${listing.supplier.emirate}`) }}</template></span>
          </span>
          <ChevronRight class="size-5 text-slate-400 transition group-hover:translate-x-0.5 rtl:rotate-180" aria-hidden="true" />
        </NuxtLink>

        <div class="relative overflow-hidden rounded-2xl border border-dashed border-slate-300 p-5">
          <p class="relative text-sm text-slate-600">{{ $t('rfq.ctaText') }}</p>
          <NuxtLink v-if="!auth.isLoggedIn" :to="{ path: '/register', query: { redirect: route.fullPath } }" class="btn-primary relative mt-3">{{ $t('nav.register') }}</NuxtLink>
          <NuxtLink
            v-else-if="auth.company?.capabilities.can_buy && auth.can('rfqs.create')"
            :to="{ path: '/garage/rfqs/new', query: listing.part ? { part: listing.part.id } : { name: listing.title, oem: listing.oem_number ?? undefined } }"
            class="btn-primary relative mt-3"
          >
            {{ $t('rfq.requestQuote') }}
          </NuxtLink>
        </div>

        <NuxtLink v-if="data.groupDeal" :to="`/group-deals/${data.groupDeal.id}`" class="flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-700 hover:bg-brand-100" data-testid="group-deal-link">
          {{ $t('group.onProduct', { price: formatMoney(data.groupDeal.price, locale) }) }}<ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" />
        </NuxtLink>
        <NuxtLink v-if="listing.part && data.otherOffers" :to="{ path: '/products', query: { part: listing.part.id } }" class="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-600">
          {{ $t('market.otherOffers', { n: data.otherOffers }, data.otherOffers) }}<ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" />
        </NuxtLink>
      </div>
    </div>

    <div class="mt-10 grid gap-5 lg:grid-cols-2">
      <section v-if="listing.description" class="pub-card lg:col-span-2">
        <h2 class="pub-card-title text-base">{{ $t('inventory.description') }}</h2>
        <p class="whitespace-pre-line text-slate-700">{{ listing.description }}</p>
      </section>

      <section class="pub-card space-y-3">
        <h2 class="pub-card-title text-base">{{ $t('parts.fitment') }}</h2>
        <div v-if="supplierFitments.length">
          <p class="text-xs font-medium text-success">{{ $t('market.supplierConfirmed') }}</p>
          <ul class="mt-1 divide-y divide-slate-100 text-sm">
            <li v-for="(f, i) in supplierFitments" :key="`s${i}`" class="py-2" dir="ltr">{{ f.label }}</li>
          </ul>
        </div>
        <div v-if="catalogueFitments.length">
          <p class="text-xs font-medium text-warning">{{ $t('parts.fitmentDisclaimer') }}</p>
          <ul class="mt-1 divide-y divide-slate-100 text-sm">
            <li v-for="(f, i) in catalogueFitments" :key="`c${i}`" class="py-2" dir="ltr">{{ f.label }}</li>
          </ul>
        </div>
        <p v-if="!listing.fitments?.length" class="text-sm text-slate-600">{{ $t('market.noFitment') }}</p>
      </section>

      <section v-if="listing.numbers?.length" class="pub-card">
        <h2 class="pub-card-title text-base">{{ $t('parts.numbers') }}</h2>
        <ul class="flex flex-wrap gap-2 text-sm">
          <li v-for="n in listing.numbers" :key="n.number" class="rounded-lg bg-slate-100 px-2.5 py-1 font-mono" dir="ltr" :title="$t(`parts.numberType.${n.type}`)">{{ n.number }}</li>
        </ul>
        <NuxtLink v-if="listing.part" :to="`/parts/${listing.part.id}`" class="mt-4 inline-flex text-sm font-medium text-brand-700 hover:text-brand-600">{{ $t('market.catalogueEntry') }}</NuxtLink>
      </section>
    </div>
  </div>
</template>
