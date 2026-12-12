<script setup lang="ts">
import { ArrowRightLeft, Car, ChevronLeft, ChevronRight, PackageSearch, SlidersHorizontal } from 'lucide-vue-next'
import type { MarketListing, Pagination, PartCondition, SponsoredResult, VehicleSelection } from '~/types/api'

// Public marketplace search: what verified suppliers have in stock. Server-rendered; state lives in the URL.
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const api = useApi()

const num = (v: unknown) => (v ? Number(v) : null)
const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).map(String)

const { data: categories } = await usePartCategories()

const query = computed(() => route.query)
const { data: result, pending } = await useAsyncData(
  'market-search',
  async () => {
    const q = query.value
    const res = await api<MarketListing[]>('/marketplace/listings', {
      company: false,
      query: {
        q: q.q, deals: q.deals ? 1 : undefined, category: q.category, make: q.make, model: q.model, generation: q.generation, engine: q.engine, year: q.year,
        'condition[]': list(q.condition), brand: q.brand, supplier: q.supplier, part: q.part, min_price: q.min_price, max_price: q.max_price, sort: q.sort, page: q.page,
      },
    })
    return { items: res.data, pagination: res.meta.pagination as Pagination, sponsored: (res.meta.sponsored ?? []) as SponsoredResult[] }
  },
  { watch: [query] },
)

// Sponsored results are paid places (roadmap A13): labelled, and a click is counted for the supplier.
const countClick = (placement: string) => {
  api(`/sponsored/${placement}/click`, { method: 'POST', company: false }).catch(() => {})
}

// ---- filters (all pushed into the URL) ----
const vehicle = ref<VehicleSelection>({
  make_id: num(route.query.make), model_id: num(route.query.model), generation_id: num(route.query.generation),
  engine_id: num(route.query.engine), year: num(route.query.year),
})
const conditions = ref<PartCondition[]>(list(route.query.condition) as PartCondition[])
const price = reactive({ min: String(route.query.min_price ?? ''), max: String(route.query.max_price ?? '') })

function push(patch: Record<string, unknown>) {
  const next = { ...route.query, ...patch, page: undefined } as Record<string, unknown>
  router.push({ query: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) as never })
}
watch(vehicle, (v) => push({ make: v.make_id, model: v.model_id, generation: v.generation_id, engine: v.engine_id, year: v.year }), { deep: true })
watch(conditions, (c) => push({ condition: c }), { deep: true })
const applyPrice = () => push({ min_price: price.min, max_price: price.max })
const clearVehicle = () => (vehicle.value = { make_id: null, model_id: null, generation_id: null, engine_id: null, year: null })

const activeCategory = computed(() => String(route.query.category ?? ''))
const categoryName = computed(() => {
  for (const c of categories.value) {
    if (c.slug === activeCategory.value) return c.name
    const child = c.children.find((x) => x.slug === activeCategory.value)
    if (child) return child.name
  }
  return ''
})
// A search that looks like a part number (digits, no spaces, 5+ characters) can be cross-referenced.
const numberLike = computed(() => {
  const q = String(route.query.q ?? '').trim()
  return /\d/.test(q) && !/\s/.test(q) && q.replace(/[^A-Za-z0-9]/g, '').length >= 5 ? q : ''
})
const heading = computed(() => (route.query.q ? `“${route.query.q}”` : route.query.deals ? t('deals.title') : categoryName.value || t('market.title')))
useSeoMeta({ title: () => heading.value, description: () => t('market.metaDescription') })

const sort = computed({
  get: () => String(route.query.sort ?? ''),
  set: (v: string) => push({ sort: v }),
})
const page = computed(() => result.value?.pagination.current_page ?? 1)
const lastPage = computed(() => result.value?.pagination.last_page ?? 1)
const goPage = (p: number) => router.push({ query: { ...route.query, page: p > 1 ? String(p) : undefined } })
</script>

<template>
  <div class="bg-[#f6f7f9]">

    <div class="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 class="text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-3xl">{{ heading }}</h1>
      <div class="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-white p-4 lg:flex-row lg:items-center">
        <span class="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-ink"><Car class="size-4 text-slate-400" :stroke-width="1.6" aria-hidden="true" />{{ $t('parts.forVehicle') }}</span>
        <div class="min-w-0 flex-1"><VehiclePicker v-model="vehicle" compact /></div>
        <button v-if="vehicle.make_id" type="button" class="shrink-0 text-sm text-slate-500 underline decoration-slate-300 hover:text-ink" @click="clearVehicle">{{ $t('parts.clearVehicle') }}</button>
      </div>
    </div>

    <div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[260px_1fr]">
      <aside class="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-white md:sticky md:top-32 md:self-start">
        <p class="flex items-center gap-2 px-5 py-4 text-sm font-medium text-ink"><SlidersHorizontal class="size-4 text-slate-400" :stroke-width="1.6" aria-hidden="true" />{{ $t('market.filters') }}</p>
        <fieldset class="p-5 text-sm">
          <legend class="sr-only">{{ $t('inventory.condition') }}</legend>
          <p class="pub-card-title" aria-hidden="true">{{ $t('inventory.condition') }}</p>
          <label v-for="c in PART_CONDITIONS" :key="c" class="flex cursor-pointer items-center gap-2.5 rounded-lg px-1 py-1.5 text-slate-600 hover:text-ink">
            <input v-model="conditions" type="checkbox" :value="c" class="size-4 rounded accent-ink"> <span class="size-1.5 rounded-full" :class="conditionDot(c)" aria-hidden="true" /> {{ $t(`condition.${c}`) }}
          </label>
        </fieldset>
        <form class="p-5 text-sm" @submit.prevent="applyPrice">
          <p class="pub-card-title">{{ $t('market.priceRange') }}</p>
          <div class="flex items-center gap-2">
            <input v-model="price.min" type="number" min="0" class="input h-9 rounded-lg" dir="ltr" :placeholder="$t('market.min')" :aria-label="$t('market.min')">
            <span class="text-slate-400">–</span>
            <input v-model="price.max" type="number" min="0" class="input h-9 rounded-lg" dir="ltr" :placeholder="$t('market.max')" :aria-label="$t('market.max')">
          </div>
          <button class="mt-3 h-9 w-full rounded-full bg-ink text-sm font-medium text-white transition hover:bg-ink-2">{{ $t('market.apply') }}</button>
        </form>
        <div class="p-5"><CategoryNav :categories="categories" :active="activeCategory" /></div>
      </aside>

      <section :aria-busy="pending">
        <NuxtLink
          v-if="numberLike"
          :to="{ path: '/cross-reference', query: { number: numberLike } }"
          class="mb-5 flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 text-sm text-slate-600 transition hover:border-slate-300"
        >
          <ArrowRightLeft class="size-5 shrink-0 text-brand-600" />
          <span class="flex-1">{{ $t('xref.compareCta', { number: numberLike }) }}</span>
          <span class="font-medium text-ink">{{ $t('xref.search') }} →</span>
        </NuxtLink>
        <div class="mb-5 flex flex-wrap items-center gap-3">
          <p v-if="result" class="text-sm text-slate-500">
            <span class="font-medium text-ink">{{ $t('market.count', { n: result.pagination.total }, result.pagination.total) }}</span>
          </p>
          <label class="ms-auto flex items-center gap-2 text-sm text-slate-400">
            {{ $t('market.sort') }}
            <select v-model="sort" class="input h-9 w-auto rounded-full ps-4 text-slate-700">
              <option value="">{{ route.query.q ? $t('market.sortRelevance') : $t('market.sortNewest') }}</option>
              <option value="price_asc">{{ $t('market.sortPriceAsc') }}</option>
              <option value="price_desc">{{ $t('market.sortPriceDesc') }}</option>
              <option value="newest">{{ $t('market.sortNewest') }}</option>
            </select>
          </label>
        </div>

        <div v-if="result && !result.items.length" class="pub-card py-4">
          <EmptyState :icon="PackageSearch" :title="$t('market.empty')" :description="$t('market.emptyHint')">
            <NuxtLink :to="{ path: '/parts', query: { q: route.query.q } }" class="btn-secondary">{{ $t('market.searchCatalogue') }}</NuxtLink>
          </EmptyState>
        </div>

        <section v-if="result?.sponsored.length" class="mb-6" :aria-label="$t('sponsored.label')" data-testid="sponsored-results">
          <ul class="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <li v-for="s in result.sponsored" :key="s.placement" class="flex flex-col" @click.capture="countClick(s.placement)">
              <p class="mb-1.5 text-xs font-medium text-slate-500" :title="$t('sponsored.why')">{{ $t('sponsored.label') }}</p>
              <ListingCard :listing="s.listing" class="w-full flex-1" />
            </li>
          </ul>
        </section>

        <ul v-if="result && result.items.length" class="grid grid-cols-2 gap-4 lg:grid-cols-3" :class="{ 'opacity-60 transition-opacity': pending }">
          <li v-for="l in result.items" :key="l.id" class="flex"><ListingCard :listing="l" class="w-full" /></li>
        </ul>

        <nav v-if="lastPage > 1" class="mt-8 flex items-center justify-center gap-2 text-sm" :aria-label="$t('parts.pagination')">
          <button type="button" class="btn-secondary size-9 p-0" :disabled="page <= 1" :aria-label="$t('parts.prev')" @click="goPage(page - 1)"><ChevronLeft class="size-4 rtl:rotate-180" aria-hidden="true" /></button>
          <span class="px-2 text-slate-600 tabular-nums">{{ page }} / {{ lastPage }}</span>
          <button type="button" class="btn-secondary size-9 p-0" :disabled="page >= lastPage" :aria-label="$t('parts.next')" @click="goPage(page + 1)"><ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" /></button>
        </nav>
      </section>
    </div>
  </div>
</template>
