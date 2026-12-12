<script setup lang="ts">
import { BadgeCheck, CalendarCheck, ChevronLeft, ChevronRight, MapPin, PackageSearch, RotateCcw, Star } from 'lucide-vue-next'
import type { MarketListing, Pagination, Scorecard, SupplierProfile } from '~/types/api'

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const api = useApi()
const slug = String(route.params.slug)

const { data: supplier, error } = await useAsyncData(`supplier-${slug}`, async () => (await api<SupplierProfile>(`/suppliers/${slug}`, { company: false })).data)
if (error.value || !supplier.value) throw createError({ statusCode: 404, statusMessage: t('market.supplierNotFound'), fatal: true })

const { data: scorecard } = await useAsyncData(`supplier-score-${slug}`, async () => (await api<Scorecard>(`/suppliers/${slug}/scorecard`, { company: false }).catch(() => null))?.data ?? null)

const query = computed(() => route.query)
const { data: result } = await useAsyncData(
  `supplier-listings-${slug}`,
  async () => {
    const res = await api<MarketListing[]>('/marketplace/listings', { company: false, query: { supplier: slug, category: query.value.category, page: query.value.page } })
    return { items: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [query] },
)

const memberSince = computed(() => supplier.value?.member_since
  ? new Date(supplier.value.member_since).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE', { year: 'numeric', month: 'long' })
  : '')
useSeoMeta({
  title: () => supplier.value?.name ?? '',
  description: () => t('market.supplierMeta', { name: supplier.value?.name ?? '', n: supplier.value?.listing_count ?? 0 }),
})
const page = computed(() => result.value?.pagination.current_page ?? 1)
const lastPage = computed(() => result.value?.pagination.last_page ?? 1)
const goPage = (p: number) => router.push({ query: { ...route.query, page: p > 1 ? String(p) : undefined } })
</script>

<template>
  <div v-if="supplier">
    <PublicHero :title="supplier.name" :sub="supplier.description ?? undefined">
      <template #title>
        <span class="inline-flex flex-wrap items-center gap-3">
          {{ supplier.name }}
          <span class="inline-flex items-center gap-1 rounded-full bg-lime px-2.5 py-1 text-xs font-semibold text-[#1f0d02]"><BadgeCheck class="size-3.5" aria-hidden="true" />{{ $t('market.verified') }}</span>
        </span>
      </template>
      <div class="flex flex-wrap gap-2 text-sm text-white/75">
        <span class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">{{ $t(`businessType.${supplier.business_type}`) }}</span>
        <span v-if="supplier.area" class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
          <MapPin class="size-3.5" aria-hidden="true" />{{ $t(`area.${supplier.area}`) }}<template v-if="supplier.emirate">, {{ $t(`emirates.${supplier.emirate}`) }}</template>
        </span>
        <a v-if="supplier.rating_count" href="#reviews" class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 hover:border-white/25">
          <Star class="size-3.5 fill-lime text-lime" aria-hidden="true" /><span dir="ltr">{{ Number(supplier.rating).toFixed(1) }}</span> ({{ supplier.rating_count }})
        </a>
        <span v-if="memberSince" class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1"><CalendarCheck class="size-3.5" aria-hidden="true" />{{ $t('market.memberSince', { date: memberSince }) }}</span>
      </div>
      <SupplierBadges v-if="scorecard?.badges.length" :badges="scorecard.badges" dark class="mt-3" />
      <div v-if="supplier.brands.length" class="mt-3 flex flex-wrap gap-1.5">
        <span v-for="b in supplier.brands" :key="b.id" class="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-white/80">{{ b.name }}</span>
      </div>
    </PublicHero>

    <div class="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <div class="flex justify-end">
        <SaveSupplierButton :slug="supplier.slug" />
      </div>
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <NuxtLink :to="{ query: {} }" class="rounded-full border px-3.5 py-1.5 transition" :class="!route.query.category ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'">
          {{ $t('parts.allCategories') }} · {{ supplier.listing_count }}
        </NuxtLink>
        <NuxtLink v-for="c in supplier.categories" :key="c.slug" :to="{ query: { category: c.slug } }" class="rounded-full border px-3.5 py-1.5 transition" :class="route.query.category === c.slug ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'">
          {{ c.name }}
        </NuxtLink>
      </div>

      <div v-if="result && !result.items.length" class="pub-card py-4"><EmptyState :icon="PackageSearch" :title="$t('market.supplierEmpty')" /></div>
      <ul v-else-if="result" class="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        <li v-for="l in result.items" :key="l.id" class="flex"><ListingCard :listing="l" class="w-full" /></li>
      </ul>

      <nav v-if="lastPage > 1" class="flex items-center justify-center gap-2 text-sm" :aria-label="$t('parts.pagination')">
        <button type="button" class="btn-secondary size-9 p-0" :disabled="page <= 1" :aria-label="$t('parts.prev')" @click="goPage(page - 1)"><ChevronLeft class="size-4 rtl:rotate-180" aria-hidden="true" /></button>
        <span class="px-2 text-slate-600 tabular-nums">{{ page }} / {{ lastPage }}</span>
        <button type="button" class="btn-secondary size-9 p-0" :disabled="page >= lastPage" :aria-label="$t('parts.next')" @click="goPage(page + 1)"><ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" /></button>
      </nav>

      <SupplierScorecard v-if="scorecard" :card="scorecard" />

      <div class="grid gap-5 lg:grid-cols-3">
        <div id="reviews" class="lg:col-span-2"><SupplierReviews :slug="slug" /></div>
        <section class="pub-card h-fit text-sm">
          <h2 class="pub-card-title flex items-center gap-2 text-base"><RotateCcw class="size-4 text-brand-600" aria-hidden="true" />{{ $t('cases.returnPolicy') }}</h2>
          <p v-if="supplier.return_policy" class="whitespace-pre-line text-slate-600">{{ supplier.return_policy }}</p>
          <p v-else class="text-slate-600">{{ $t('market.noReturnPolicy') }}</p>
          <p class="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">{{ $t('market.returnPolicyNote') }}</p>
        </section>
      </div>
    </div>
  </div>
</template>
