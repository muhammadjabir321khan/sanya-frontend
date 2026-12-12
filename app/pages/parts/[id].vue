<script setup lang="ts">
import { BadgeCheck, ChevronRight, FileText } from 'lucide-vue-next'
import type { MarketListing, Pagination, Part } from '~/types/api'

const route = useRoute()
const { t } = useI18n()
const api = useApi()
const auth = useAuthStore()

const { data: part, error } = await useAsyncData(`part-${route.params.id}`, async () => (await api<Part>(`/parts/${route.params.id}`, { company: false })).data)
if (error.value || !part.value) throw createError({ statusCode: 404, statusMessage: t('parts.notFound'), fatal: true })

// Offers from verified suppliers for this catalogue part, cheapest first.
const { data: offers } = await useAsyncData(`part-offers-${route.params.id}`, async () => {
  const res = await api<MarketListing[]>('/marketplace/listings', { company: false, query: { part: route.params.id, sort: 'price_asc', per_page: 6 } })
  return { items: res.data, total: (res.meta.pagination as Pagination).total }
})

const specs = computed(() => Object.entries(part.value?.specifications ?? {}))
const numberType = (type: string) => t(`parts.numberType.${type}`)

useSeoMeta({
  title: () => [part.value?.name, part.value?.oem_number].filter(Boolean).join(' – '),
  description: () => t('parts.detailMeta', { name: part.value?.name ?? '', number: part.value?.oem_number ?? '' }),
})
</script>

<template>
  <div v-if="part">
    <PublicHero :title="part.name" :sub="part.description ?? undefined">
      <template #title>
        <nav class="mb-4 flex flex-wrap items-center gap-1.5 text-sm font-normal text-white/60">
          <NuxtLink to="/parts" class="hover:text-white">{{ $t('parts.title') }}</NuxtLink>
          <template v-if="part.category">
            <ChevronRight class="size-3.5 rtl:rotate-180" aria-hidden="true" />
            <NuxtLink :to="{ path: '/parts', query: { category: part.category.slug } }" class="hover:text-white">{{ part.category.name }}</NuxtLink>
          </template>
        </nav>
        {{ part.name }}
      </template>
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <span v-if="part.oem_number" class="rounded-lg border border-white/10 bg-white/5 px-3 py-1 font-mono text-white" dir="ltr">{{ part.oem_number }}</span>
        <span v-if="part.brand" class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium" :class="part.brand.is_genuine ? 'bg-lime text-[#1f0d02]' : 'bg-white/10 text-white/80'">
          <BadgeCheck v-if="part.brand.is_genuine" class="size-3.5" aria-hidden="true" />{{ part.brand.name }}<template v-if="part.brand.is_genuine"> · {{ $t('parts.genuine') }}</template>
        </span>
      </div>
    </PublicHero>

    <div class="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <section v-if="offers?.items.length" class="space-y-4">
        <div class="flex items-baseline justify-between">
          <h2 class="text-lg font-semibold text-slate-900">{{ $t('market.offers', { n: offers.total }, offers.total) }}</h2>
          <NuxtLink v-if="offers.total > offers.items.length" :to="{ path: '/products', query: { part: part.id, sort: 'price_asc' } }" class="text-sm font-medium text-brand-600 hover:underline">{{ $t('market.seeAll') }}</NuxtLink>
        </div>
        <ul class="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          <li v-for="l in offers.items" :key="l.id" class="flex"><ListingCard :listing="l" class="w-full" /></li>
        </ul>
      </section>

      <div class="glass relative flex flex-wrap items-center gap-4 overflow-hidden rounded-2xl bg-ink p-6">
        <div aria-hidden="true" class="pointer-events-none absolute -end-16 -top-20 size-56 rounded-full bg-lime/10 blur-3xl" />
        <p class="relative flex-1 text-white/85">{{ $t('rfq.ctaText') }}</p>
        <NuxtLink v-if="!auth.isLoggedIn" :to="{ path: '/register', query: { redirect: route.fullPath } }" class="btn-primary relative">{{ $t('nav.register') }}</NuxtLink>
        <NuxtLink v-else-if="auth.company?.capabilities.can_buy && auth.can('rfqs.create')" :to="{ path: '/garage/rfqs/new', query: { part: part!.id } }" class="btn-primary relative">{{ $t('rfq.requestQuote') }}</NuxtLink>
      </div>

      <div class="grid gap-5 lg:grid-cols-2">
        <section class="pub-card">
          <h2 class="pub-card-title text-base">{{ $t('parts.fitment') }}</h2>
          <p class="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">{{ $t('parts.fitmentDisclaimer') }}</p>
          <ul v-if="part.fitments?.length" class="mt-3 divide-y divide-slate-100 text-sm">
            <li v-for="(f, i) in part.fitments" :key="i" class="py-2.5">
              <span class="font-medium text-slate-800" dir="ltr">{{ f.label }}</span>
              <span v-if="f.notes" class="text-slate-500"> · {{ f.notes }}</span>
            </li>
          </ul>
          <p v-else class="mt-3 text-sm text-slate-600">{{ $t('parts.noFitment') }}</p>
        </section>

        <div class="space-y-5">
          <section v-if="part.numbers?.length" class="pub-card">
            <h2 class="pub-card-title text-base">{{ $t('parts.numbers') }}</h2>
            <table class="w-full text-sm">
              <tbody class="divide-y divide-slate-100">
                <tr v-for="n in part.numbers" :key="n.number + n.type">
                  <td class="py-2.5 font-mono text-slate-900" dir="ltr">{{ n.number }}</td>
                  <td class="py-2.5 text-slate-600">{{ numberType(n.type) }}</td>
                  <td class="py-2.5 text-end text-slate-600">{{ n.brand ?? '' }}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section v-if="specs.length" class="pub-card">
            <h2 class="pub-card-title flex items-center gap-2 text-base"><FileText class="size-4 text-brand-600" aria-hidden="true" />{{ $t('parts.specifications') }}</h2>
            <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <template v-for="[k, v] in specs" :key="k">
                <dt class="text-slate-500">{{ k }}</dt>
                <dd class="text-slate-900">{{ v }}</dd>
              </template>
            </dl>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>
