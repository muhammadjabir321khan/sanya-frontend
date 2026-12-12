<script setup lang="ts">
import { ChevronLeft, ChevronRight, Search, Store } from 'lucide-vue-next'
import type { Pagination, SupplierSummary } from '~/types/api'

// Public directory of verified suppliers; filters live in the URL.
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const api = useApi()
useSeoMeta({ title: () => t('suppliersPage.title'), description: () => t('suppliersPage.sub') })

const { data: categories } = await usePartCategories()
const query = computed(() => route.query)
const { data: result, pending } = await useAsyncData('supplier-directory', async () => {
  const q = query.value
  const res = await api<SupplierSummary[]>('/suppliers', { company: false, query: { q: q.q, category: q.category, area: q.area, page: q.page, per_page: 12 } })
  return { items: res.data, pagination: res.meta.pagination as Pagination }
}, { watch: [query] })

const text = ref(String(route.query.q ?? ''))
function push(patch: Record<string, unknown>) {
  const next = { ...route.query, ...patch, page: undefined } as Record<string, unknown>
  router.push({ query: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null && v !== undefined && v !== '')) as Record<string, string> })
}
const page = computed(() => result.value?.pagination.current_page ?? 1)
const lastPage = computed(() => result.value?.pagination.last_page ?? 1)
const goPage = (p: number) => router.push({ query: { ...route.query, page: p > 1 ? String(p) : undefined } })
</script>

<template>
  <div class="bg-[#f6f7f9]">
    <PublicHero :title="$t('suppliersPage.title')" :sub="$t('suppliersPage.sub')" :eyebrow="$t('home.nav.suppliers')">
      <form class="flex max-w-3xl flex-wrap gap-2" role="search" @submit.prevent="push({ q: text.trim() })">
        <div class="relative min-w-60 flex-1">
          <Search class="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-white/45" aria-hidden="true" />
          <input v-model="text" type="search" class="input h-12 rounded-xl ps-12 text-[15px]" :placeholder="$t('suppliersPage.searchPlaceholder')" :aria-label="$t('suppliersPage.searchLabel')">
        </div>
        <label class="sr-only" for="sup-area">{{ $t('suppliersPage.area') }}</label>
        <select id="sup-area" class="input h-12 w-auto rounded-xl" :value="route.query.area ?? ''" @change="push({ area: ($event.target as HTMLSelectElement).value })">
          <option value="">{{ $t('suppliersPage.allAreas') }}</option>
          <option v-for="a in SHARJAH_AREAS" :key="a" :value="a">{{ $t(`area.${a}`) }}</option>
        </select>
        <button class="btn-primary h-12 rounded-xl px-6">{{ $t('home.search') }}</button>
      </form>
    </PublicHero>

    <div class="mx-auto max-w-[1320px] px-4 py-10 sm:px-6">
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" class="chip" :class="!route.query.category ? 'chip-on' : ''" @click="push({ category: undefined })">{{ $t('parts.allCategories') }}</button>
        <button v-for="c in categories" :key="c.slug" type="button" class="chip" :class="route.query.category === c.slug ? 'chip-on' : ''" @click="push({ category: c.slug })">{{ c.name }}</button>
      </div>

      <p v-if="result" class="mt-8 text-sm font-medium text-ink">{{ $t('suppliersPage.count', { n: result.pagination.total }, result.pagination.total) }}</p>

      <div v-if="result && !result.items.length" class="pub-card mt-4 py-4">
        <EmptyState :icon="Store" :title="$t('suppliersPage.empty')" :description="$t('suppliersPage.emptyHint')" />
      </div>
      <ul v-else-if="result" class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" :class="{ 'opacity-60': pending }">
        <li v-for="s in result.items" :key="s.slug" class="flex"><SupplierCard :supplier="s" class="w-full" /></li>
      </ul>

      <nav v-if="lastPage > 1" class="mt-8 flex items-center justify-center gap-2 text-sm" :aria-label="$t('parts.pagination')">
        <button type="button" class="btn-secondary size-9 p-0" :disabled="page <= 1" :aria-label="$t('parts.prev')" @click="goPage(page - 1)"><ChevronLeft class="size-4 rtl:rotate-180" aria-hidden="true" /></button>
        <span class="px-2 text-slate-600 tabular-nums">{{ page }} / {{ lastPage }}</span>
        <button type="button" class="btn-secondary size-9 p-0" :disabled="page >= lastPage" :aria-label="$t('parts.next')" @click="goPage(page + 1)"><ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" /></button>
      </nav>
    </div>
  </div>
</template>

<style scoped>
@reference "~/assets/css/main.css";

.chip {
  @apply rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 text-slate-600 transition hover:border-slate-300 hover:text-ink;
}
.chip-on {
  @apply border-ink bg-ink text-white hover:border-ink hover:text-white;
}
</style>
