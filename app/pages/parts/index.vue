<script setup lang="ts">
import { BookOpen, Car, ChevronLeft, ChevronRight, Search } from 'lucide-vue-next'
import type { Pagination, Part, VehicleSelection } from '~/types/api'

// Public parts catalogue search, server-rendered for SEO. All state lives in the URL query.
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const api = useApi()

const num = (v: unknown) => (v ? Number(v) : null)
const query = computed(() => route.query)

const { data: categories } = await usePartCategories()

const { data: result, pending } = await useAsyncData(
  'parts-search',
  async () => {
    const q = query.value
    const res = await api<Part[]>('/parts', {
      company: false,
      query: { q: q.q, category: q.category, make: q.make, model: q.model, generation: q.generation, engine: q.engine, year: q.year, page: q.page },
    })
    return { parts: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [query] },
)

// ---- filter state (pushed into the URL) ----
const text = ref(String(route.query.q ?? ''))
const vehicle = ref<VehicleSelection>({
  make_id: num(route.query.make), model_id: num(route.query.model), generation_id: num(route.query.generation),
  engine_id: num(route.query.engine), year: num(route.query.year),
})

function push(patch: Record<string, unknown>) {
  const next = { ...route.query, ...patch, page: undefined } as Record<string, unknown>
  router.push({ query: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null && v !== undefined && v !== '')) as Record<string, string> })
}
const submitText = () => push({ q: text.value.trim() })
watch(vehicle, (v) => push({ make: v.make_id, model: v.model_id, generation: v.generation_id, engine: v.engine_id, year: v.year }), { deep: true })
const hasVehicle = computed(() => !!vehicle.value.make_id)
function clearVehicle() {
  vehicle.value = { make_id: null, model_id: null, generation_id: null, engine_id: null, year: null }
}

const activeCategory = computed(() => String(route.query.category ?? ''))
const categoryName = computed(() => {
  for (const c of categories.value) {
    if (c.slug === activeCategory.value) return c.name
    const child = c.children.find((x) => x.slug === activeCategory.value)
    if (child) return child.name
  }
  return ''
})

const heading = computed(() => (route.query.q ? `“${route.query.q}”` : categoryName.value || t('parts.title')))
useSeoMeta({
  title: () => heading.value,
  description: () => t('parts.metaDescription'),
})

const page = computed(() => result.value?.pagination.current_page ?? 1)
const lastPage = computed(() => result.value?.pagination.last_page ?? 1)
const goPage = (p: number) => router.push({ query: { ...route.query, page: p > 1 ? String(p) : undefined } })
</script>

<template>
  <div>
    <PublicHero :title="heading" :sub="$t('parts.heroSub')" :eyebrow="$t('parts.title')">
      <form class="flex max-w-3xl gap-2" role="search" @submit.prevent="submitText">
        <div class="relative flex-1">
          <Search class="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-white/45" aria-hidden="true" />
          <input v-model="text" type="search" class="input h-12 rounded-xl ps-12 text-[15px]" :placeholder="$t('home.searchPlaceholder')" :aria-label="$t('home.search')">
        </div>
        <button class="btn-primary h-12 rounded-xl px-6 text-[15px]">{{ $t('home.search') }}</button>
      </form>
      <div class="mt-4 max-w-5xl rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <div class="mb-3 flex items-center justify-between gap-3 text-sm">
          <span class="inline-flex items-center gap-2 font-medium text-white"><Car class="size-4 text-lime" aria-hidden="true" />{{ $t('parts.forVehicle') }}</span>
          <button v-if="hasVehicle" type="button" class="text-white/60 underline decoration-white/30 hover:text-white" @click="clearVehicle">{{ $t('parts.clearVehicle') }}</button>
        </div>
        <VehiclePicker v-model="vehicle" compact />
      </div>
    </PublicHero>

    <div class="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[260px_1fr]">
      <aside class="md:sticky md:top-24 md:self-start"><div class="pub-card"><CategoryNav :categories="categories" :active="activeCategory" /></div></aside>

      <section :aria-busy="pending">
        <p v-if="result" class="mb-5 text-sm font-semibold text-slate-900">{{ $t('parts.count', { n: result.pagination.total }, result.pagination.total) }}</p>

        <div v-if="result && !result.parts.length" class="pub-card py-4">
          <EmptyState :icon="BookOpen" :title="$t('parts.empty')" :description="$t('parts.emptyHint')" />
        </div>

        <ul v-else-if="result" class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgb(15_33_41/0.04)]" :class="{ 'opacity-60': pending }">
          <li v-for="p in result.parts" :key="p.id" class="border-b border-slate-100 last:border-0">
            <NuxtLink :to="`/parts/${p.id}`" class="group flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition hover:bg-brand-50/50">
              <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><BookOpen class="size-4" aria-hidden="true" /></span>
              <div class="min-w-0 flex-1">
                <p class="font-semibold text-slate-900">{{ p.name }}</p>
                <p class="text-xs text-slate-500">{{ p.category?.name }}</p>
              </div>
              <span v-if="p.oem_number" class="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-700" dir="ltr">{{ p.oem_number }}</span>
              <span v-if="p.brand" class="rounded-full px-2.5 py-1 text-xs font-medium" :class="p.brand.is_genuine ? 'bg-success-soft text-success' : 'bg-slate-100 text-slate-700'">{{ p.brand.name }}</span>
              <ChevronRight class="size-4 text-slate-400 transition group-hover:translate-x-0.5 rtl:rotate-180" aria-hidden="true" />
            </NuxtLink>
          </li>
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
