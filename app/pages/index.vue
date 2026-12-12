<script setup lang="ts">
import {
  ArrowRight, BadgeCheck, BatteryCharging, Car, ChevronLeft, ChevronRight, CircleDot, ClipboardList, Cog, Disc3, FileText, Filter, Gauge,
  HandCoins, Lightbulb, MessagesSquare, PackageSearch, ScanSearch, ShieldCheck, Sparkles, Store, Thermometer, Truck, Wrench, Zap,
} from 'lucide-vue-next'
import type { Component } from 'vue'
import type { MarketListing, SupplierSummary } from '~/types/api'

/*
 * Marketplace home. Everything shown is live data (categories, listings, suppliers, brands) or
 * describes what the platform really does today; sections without data are hidden.
 */
const { t } = useI18n()
useSeoMeta({ title: () => t('home.title'), description: () => t('home.hero.one.sub') })
const api = useApi()

const [{ data: categories }, { data: featured }, { data: suppliers }, { data: brands }, { data: genuine }, { data: deals }] = await Promise.all([
  usePartCategories(),
  useAsyncData('home-featured', async () => {
    const res = await api<MarketListing[]>('/marketplace/listings', { company: false, query: { per_page: 9 } })
    return { items: res.data, total: (res.meta.pagination as { total: number }).total }
  }, { default: () => ({ items: [] as MarketListing[], total: 0 }) }),
  useAsyncData('home-suppliers', async () => {
    const res = await api<SupplierSummary[]>('/suppliers', { company: false, query: { per_page: 4 } })
    return { items: res.data, total: (res.meta.pagination as { total: number }).total }
  }, { default: () => ({ items: [] as SupplierSummary[], total: 0 }) }),
  useAsyncData('home-brands', async () => (await api<{ id: number; name: string; is_genuine: boolean }[]>('/catalogue/brands', { company: false })).data, {
    default: () => [] as { id: number; name: string; is_genuine: boolean }[],
  }),
  useAsyncData('home-genuine', async () => (await api<MarketListing[]>('/marketplace/listings', { company: false, query: { 'condition[]': ['new_genuine', 'new_oem'], per_page: 5 } })).data, {
    default: () => [] as MarketListing[],
  }),
  useAsyncData('home-deals', async () => (await api<MarketListing[]>('/marketplace/listings', { company: false, query: { deals: 1, per_page: 5 } })).data, {
    default: () => [] as MarketListing[],
  }),
])

const icons: Record<string, Component> = {
  engines: Cog, transmission: Gauge, body: Car, lighting: Lightbulb, suspension: CircleDot, brakes: Disc3,
  filters: Filter, batteries: BatteryCharging, electrical: Zap, cooling: Thermometer, accessories: Sparkles,
}

// ---- hero slider ----
const slides = [
  { key: 'one', art: ['disc', 'wheel', 'filter'], bg: 'from-[#0b1628] via-[#111f37] to-[#1a2a47]', glow: 'rgb(249_115_22/0.38)', primary: '/products', secondary: '/suppliers' },
  { key: 'two', art: ['piston', 'gears', 'plug'], bg: 'from-[#0d1a2e] via-[#13233c] to-[#1d3150]', glow: 'rgb(56_189_248/0.22)', primary: '/garage/rfqs/new', secondary: '/how-it-works' },
  { key: 'three', art: ['battery', 'headlight', 'radiator'], bg: 'from-[#141a24] via-[#1d1f27] to-[#2a2420]', glow: 'rgb(251_146_60/0.30)', primary: '/register', secondary: '/pricing' },
] as const
const slide = ref(0)
const paused = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
const go = (i: number) => { slide.value = (i + slides.length) % slides.length }
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => { if (!paused.value) go(slide.value + 1) }, 6500)
})
onBeforeUnmount(() => clearInterval(timer))

const trust = [
  { icon: BadgeCheck, title: 'home.trust.verifiedTitle', text: 'home.trust.verifiedText' },
  { icon: MessagesSquare, title: 'home.trust.compareTitle', text: 'home.trust.compareText' },
  { icon: HandCoins, title: 'home.trust.payTitle', text: 'home.trust.payText' },
  { icon: Truck, title: 'home.trust.trackTitle', text: 'home.trust.trackText' },
]

const services = [
  { icon: ShieldCheck, key: 'verification', to: '/how-it-works#protection' },
  { icon: ClipboardList, key: 'rfq', to: '/garage/rfqs/new' },
  { icon: HandCoins, key: 'payment', to: '/how-it-works#buyers' },
  { icon: Truck, key: 'logistics', to: '/how-it-works#buyers' },
  { icon: ScanSearch, key: 'protection', to: '/how-it-works#protection' },
  { icon: FileText, key: 'terms', to: '/how-it-works#protection' },
]

const genuineBrands = computed(() => brands.value.filter((b) => b.is_genuine).slice(0, 6))
const partBrands = computed(() => brands.value.filter((b) => !b.is_genuine).slice(0, 12))

const recent = useRecentlyViewed()
onMounted(recent.load)
</script>

<template>
  <div class="bg-[#f6f7f9]">
    <!-- Hero: categories · main slider · two promo banners -->
    <section class="mx-auto max-w-[1320px] px-4 pt-5 sm:px-6">
      <div class="grid gap-4 lg:grid-cols-[250px_1fr] xl:grid-cols-[250px_1fr_280px]">
        <nav class="hidden rounded-2xl border border-slate-200/80 bg-white py-2 lg:block" :aria-label="$t('home.nav.allCategories')">
          <p class="px-4 pt-2 pb-1 text-[11px] font-medium tracking-[0.12em] text-slate-400 uppercase">{{ $t('home.nav.allCategories') }}</p>
          <ul>
            <li v-for="c in categories" :key="c.slug">
              <NuxtLink :to="{ path: '/products', query: { category: c.slug } }" class="group flex items-center gap-3 px-4 py-[7px] text-sm text-slate-600 transition hover:bg-slate-50 hover:text-ink">
                <component :is="icons[c.slug] ?? Sparkles" class="size-4 text-slate-400 group-hover:text-ink" :stroke-width="1.6" aria-hidden="true" />
                <span class="flex-1 leading-tight">{{ c.name }}</span>
                <ChevronRight class="size-3.5 opacity-0 transition group-hover:opacity-60 rtl:rotate-180" aria-hidden="true" />
              </NuxtLink>
            </li>
          </ul>
        </nav>

        <!-- Main slider -->
        <div
          class="relative min-h-[470px] overflow-hidden rounded-3xl md:min-h-[440px]"
          role="region"
          aria-roledescription="carousel"
          :aria-label="$t('home.hero.label')"
          @mouseenter="paused = true"
          @mouseleave="paused = false"
          @focusin="paused = true"
          @focusout="paused = false"
        >
          <div
            v-for="(s, i) in slides"
            v-show="slide === i"
            :key="s.key"
            class="absolute inset-0 bg-gradient-to-br text-white"
            :class="s.bg"
            role="group"
            aria-roledescription="slide"
            :aria-label="$t('home.hero.slideOf', { n: i + 1, total: slides.length })"
          >
            <div aria-hidden="true" class="absolute inset-0" :style="{ background: `radial-gradient(34rem 24rem at 78% 40%, ${s.glow.replace(/_/g, ' ')}, transparent 65%)` }" />
            <div aria-hidden="true" class="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_70%_50%,black,transparent_75%)]" />
            <div class="relative flex h-full flex-col justify-center px-8 pt-8 pb-20 md:max-w-[60%] md:ps-10 md:pe-4">
              <span class="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-1 text-xs font-medium text-white/80 ring-1 ring-white/10 backdrop-blur">
                <BadgeCheck class="size-3.5 text-[#fb923c]" aria-hidden="true" />{{ $t(`home.hero.${s.key}.badge`) }}
              </span>
              <component :is="i === 0 ? 'h1' : 'p'" class="mt-5 text-3xl leading-[1.08] font-semibold tracking-[-0.03em] md:text-[2.6rem]">{{ $t(`home.hero.${s.key}.title`) }}</component>
              <p class="mt-4 max-w-md text-base leading-relaxed text-white/60">{{ $t(`home.hero.${s.key}.sub`) }}</p>
              <div class="mt-8 flex flex-wrap gap-3">
                <NuxtLink :to="s.primary" class="inline-flex h-11 items-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-medium text-white shadow-[0_10px_30px_-10px_rgb(234_88_12/0.7)] transition hover:bg-[#f26a1b]">
                  {{ $t(`home.hero.${s.key}.primary`) }}<ArrowRight class="size-4 rtl:rotate-180" aria-hidden="true" />
                </NuxtLink>
                <NuxtLink :to="s.secondary" class="inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white/80 ring-1 ring-white/15 transition hover:bg-white/[0.06] hover:text-white">
                  {{ $t(`home.hero.${s.key}.secondary`) }}
                </NuxtLink>
              </div>
            </div>
            <!-- Illustration cluster -->
            <div aria-hidden="true" class="pointer-events-none absolute inset-y-0 end-0 hidden w-[40%] md:block">
              <div class="absolute end-[10%] top-[12%] size-44 rounded-[2rem] bg-white/[0.06] p-6 ring-1 ring-white/10 backdrop-blur-md xl:size-52"><PartArt :kind="s.art[0]" class="size-full" /></div>
              <div class="absolute start-[0%] bottom-[20%] size-28 rounded-3xl bg-white/[0.05] p-4 ring-1 ring-white/10 backdrop-blur-md xl:size-32"><PartArt :kind="s.art[1]" class="size-full" /></div>
              <div class="absolute end-[6%] bottom-[18%] size-24 rounded-3xl bg-white/[0.05] p-3.5 ring-1 ring-white/10 backdrop-blur-md"><PartArt :kind="s.art[2]" class="size-full" /></div>
            </div>
          </div>

          <!-- Controls -->
          <div class="absolute start-8 bottom-7 flex items-center gap-2 md:start-10">
            <button
              v-for="(s, i) in slides"
              :key="s.key"
              type="button"
              class="h-1.5 rounded-full transition-all"
              :class="slide === i ? 'w-6 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/60'"
              :aria-label="$t('home.hero.goTo', { n: i + 1 })"
              :aria-current="slide === i"
              @click="go(i)"
            />
          </div>
          <div class="absolute end-6 bottom-5 flex gap-2">
            <button type="button" class="grid size-10 place-items-center rounded-full text-white/70 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white" :aria-label="$t('home.hero.prev')" @click="go(slide - 1)">
              <ChevronLeft class="size-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <button type="button" class="grid size-10 place-items-center rounded-full text-white/70 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white" :aria-label="$t('home.hero.next')" @click="go(slide + 1)">
              <ChevronRight class="size-5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- Side promo banners -->
        <div class="hidden grid-rows-2 gap-4 xl:grid">
          <NuxtLink :to="{ path: '/products', query: { sort: 'newest' } }" class="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#fff6ef] to-[#ffe7d6] p-6 ring-1 ring-[#fbd9c1]/60">
            <span class="text-[11px] font-medium tracking-[0.12em] text-brand-700 uppercase">{{ $t('home.promo.newBadge') }}</span>
            <p class="mt-2 max-w-[9.5rem] text-xl leading-tight font-semibold tracking-tight text-ink">{{ $t('home.promo.newTitle') }}</p>
            <p class="mt-1 text-sm text-slate-600">{{ $t('home.promo.newText', { n: featured.total }, featured.total) }}</p>
            <span class="mt-3 inline-flex items-center gap-1 text-sm font-medium text-ink">{{ $t('home.promo.shopNow') }}<ArrowRight class="size-4 transition group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" /></span>
            <PartArt kind="disc" class="absolute -end-6 -bottom-4 w-36 transition duration-300 group-hover:scale-105" />
          </NuxtLink>
          <NuxtLink :to="{ path: '/products', query: { condition: ['new_genuine', 'new_oem'] } }" class="group relative overflow-hidden rounded-3xl bg-white p-6 ring-1 ring-slate-200/80">
            <span class="text-[11px] font-medium tracking-[0.12em] text-slate-500 uppercase">{{ $t('home.promo.genuineBadge') }}</span>
            <p class="mt-2 max-w-[10rem] text-xl leading-tight font-semibold tracking-tight text-ink">{{ $t('home.promo.genuineTitle') }}</p>
            <p class="mt-1 max-w-[10rem] text-sm text-slate-500">{{ $t('home.promo.genuineText') }}</p>
            <span class="mt-3 inline-flex items-center gap-1 text-sm font-medium text-ink">{{ $t('home.promo.shopNow') }}<ArrowRight class="size-4 transition group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" /></span>
            <PartArt kind="filter" class="absolute -end-4 -bottom-3 w-32 transition duration-300 group-hover:scale-105" />
          </NuxtLink>
        </div>
      </div>

      <!-- Trust strip -->
      <ul class="mt-4 grid gap-px overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-200/80 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="item in trust" :key="item.title" class="flex items-center gap-3.5 bg-white px-5 py-4">
          <span class="grid size-10 shrink-0 place-items-center rounded-full bg-slate-50 text-brand-600 ring-1 ring-slate-200/80"><component :is="item.icon" class="size-[18px]" :stroke-width="1.6" aria-hidden="true" /></span>
          <span>
            <span class="block text-sm font-medium text-ink">{{ $t(item.title) }}</span>
            <span class="block text-xs text-slate-500">{{ $t(item.text) }}</span>
          </span>
        </li>
      </ul>
    </section>

    <!-- Categories -->
    <section v-if="categories.length" class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('home.categoriesTitle')" :sub="$t('home.categoriesSub')" :link="{ to: '/parts', label: $t('home.browseCatalogue') }" />
      <ul class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <li v-for="c in categories" :key="c.slug">
          <NuxtLink :to="{ path: '/products', query: { category: c.slug } }" class="group flex h-full flex-col items-center rounded-2xl border border-slate-200/70 bg-white p-3 pb-4 text-center transition duration-300 hover:border-slate-300 hover:shadow-[0_24px_48px_-28px_rgb(11_22_40/0.35)]">
            <span class="grid aspect-[4/3] w-full place-items-center rounded-xl bg-[#f4f5f7]">
              <PartArt :kind="c.slug" class="w-[52%] transition duration-500 group-hover:scale-105" />
            </span>
            <span class="mt-3 text-sm font-medium text-ink">{{ c.name }}</span>
            <span v-if="c.children.length" class="mt-0.5 text-xs text-slate-400">{{ $t('home.types', { n: c.children.length }, c.children.length) }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <!-- Featured products -->
    <section class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('home.featuredTitle')" :sub="$t('home.featuredSub')" :link="{ to: '/products', label: $t('home.allProducts') }" />
      <ul class="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <li v-for="l in featured.items" :key="l.id" class="flex"><ListingCard :listing="l" class="w-full" /></li>
        <li class="flex">
          <NuxtLink to="/garage/rfqs/new" class="group flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-6 text-center transition hover:border-slate-400 hover:bg-white">
            <span class="grid size-12 place-items-center rounded-full bg-slate-50 text-brand-600 ring-1 ring-slate-200"><PackageSearch class="size-5" :stroke-width="1.6" aria-hidden="true" /></span>
            <span class="mt-4 font-medium text-ink">{{ $t('home.cantFind.title') }}</span>
            <span class="mt-1 text-sm text-slate-500">{{ $t('home.cantFind.text') }}</span>
            <span class="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700">{{ $t('home.card.requestQuote') }}<ArrowRight class="size-4 transition group-hover:translate-x-1 rtl:rotate-180" aria-hidden="true" /></span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <!-- Bulk / workshop orders band -->
    <section class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <div class="relative overflow-hidden rounded-3xl bg-ink p-8 text-white md:p-12">
        <div aria-hidden="true" class="absolute inset-0 bg-[radial-gradient(32rem_20rem_at_95%_10%,rgb(249_115_22/0.22),transparent_65%)]" />
        <div class="relative grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <span class="text-[11px] font-medium tracking-[0.14em] text-[#fdba74] uppercase">{{ $t('home.bulk.badge') }}</span>
            <h2 class="mt-3 text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{{ $t('home.bulk.title') }}</h2>
            <p class="mt-3 max-w-xl leading-relaxed text-white/60">{{ $t('home.bulk.text') }}</p>
            <div class="mt-6 flex flex-wrap gap-3">
              <NuxtLink to="/garage/rfqs/new" class="inline-flex h-11 items-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-medium text-white transition hover:bg-[#f26a1b]">
                <ClipboardList class="size-4" aria-hidden="true" />{{ $t('home.bulk.cta') }}
              </NuxtLink>
              <NuxtLink to="/how-it-works#buyers" class="inline-flex h-11 items-center rounded-full px-5 text-sm font-medium text-white/80 ring-1 ring-white/15 transition hover:bg-white/[0.06] hover:text-white">{{ $t('home.bulk.how') }}</NuxtLink>
            </div>
          </div>
          <ol class="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            <li v-for="(s, i) in ['one', 'two', 'three']" :key="s" class="flex gap-4 rounded-2xl bg-white/[0.04] p-5 ring-1 ring-white/[0.08]">
              <span class="pt-0.5 font-mono text-xs text-[#fdba74]">0{{ i + 1 }}</span>
              <span>
                <span class="block font-medium">{{ $t(`home.steps.${s}Title`) }}</span>
                <span class="mt-1 block text-sm leading-relaxed text-white/55">{{ $t(`home.steps.${s}Text`) }}</span>
              </span>
            </li>
          </ol>
        </div>
      </div>
    </section>

    <!-- Supplier showcase -->
    <section v-if="suppliers.items.length" class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('home.suppliers.title')" :sub="$t('home.suppliers.sub')" :link="{ to: '/suppliers', label: $t('home.suppliers.all', { n: suppliers.total }) }" />
      <ul class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li v-for="s in suppliers.items" :key="s.slug" class="flex"><SupplierCard :supplier="s" class="w-full" /></li>
      </ul>
    </section>

    <!-- Offers & bulk prices (only real, running supplier offers) -->
    <section v-if="deals.length" class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('deals.title')" :sub="$t('deals.sub')" :link="{ to: { path: '/products', query: { deals: '1' } }, label: $t('deals.viewAll') }" />
      <ul class="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <li v-for="l in deals" :key="l.id" class="flex"><ListingCard :listing="l" class="w-full" /></li>
      </ul>
    </section>

    <!-- Genuine & OEM -->
    <section v-if="genuine.length" class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('home.genuineTitle')" :sub="$t('home.genuineSub')" :link="{ to: { path: '/products', query: { condition: ['new_genuine', 'new_oem'] } }, label: $t('home.allProducts') }" />
      <ul class="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <li v-for="l in genuine" :key="l.id" class="flex"><ListingCard :listing="l" class="w-full" /></li>
      </ul>
    </section>

    <!-- Brands -->
    <section v-if="brands.length" class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('home.brands.title')" :sub="$t('home.brands.sub')" />
      <div class="mt-6 grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div class="rounded-2xl border border-slate-200/80 bg-white p-5">
          <p class="text-[11px] font-medium tracking-[0.12em] text-slate-400 uppercase">{{ $t('home.brands.genuine') }}</p>
          <ul class="mt-3 grid grid-cols-2 gap-2">
            <li v-for="b in genuineBrands" :key="b.id">
              <NuxtLink :to="{ path: '/products', query: { brand: b.id } }" class="flex h-14 items-center justify-center rounded-xl border border-transparent bg-[#f6f7f9] px-3 text-center text-sm font-medium text-slate-700 transition hover:border-slate-200 hover:bg-white hover:text-ink">{{ b.name }}</NuxtLink>
            </li>
          </ul>
        </div>
        <div class="rounded-2xl border border-slate-200/80 bg-white p-5">
          <p class="text-[11px] font-medium tracking-[0.12em] text-slate-400 uppercase">{{ $t('home.brands.parts') }}</p>
          <ul class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            <li v-for="b in partBrands" :key="b.id">
              <NuxtLink :to="{ path: '/products', query: { brand: b.id } }" class="flex h-14 items-center justify-center rounded-xl border border-transparent bg-[#f6f7f9] px-3 text-center text-[13px] font-semibold tracking-[0.06em] text-slate-500 uppercase transition hover:border-slate-200 hover:bg-white hover:text-ink">{{ b.name }}</NuxtLink>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <!-- Business services -->
    <section class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
      <HomeSectionHead :title="$t('home.services.title')" :sub="$t('home.services.sub')" :link="{ to: '/how-it-works', label: $t('home.services.more') }" />
      <ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="s in services" :key="s.key">
          <NuxtLink :to="s.to" class="group flex h-full gap-4 rounded-2xl border border-slate-200/70 bg-white p-5 transition duration-300 hover:border-slate-300 hover:shadow-[0_24px_48px_-28px_rgb(11_22_40/0.35)]">
            <span class="grid size-10 shrink-0 place-items-center rounded-full bg-slate-50 text-brand-600 ring-1 ring-slate-200/80"><component :is="s.icon" class="size-[18px]" :stroke-width="1.6" aria-hidden="true" /></span>
            <span>
              <span class="block font-medium text-ink">{{ $t(`home.services.${s.key}.title`) }}</span>
              <span class="mt-1 block text-sm leading-relaxed text-slate-500">{{ $t(`home.services.${s.key}.text`) }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <!-- Recently viewed (this browser only) -->
    <ClientOnly>
      <section v-if="recent.items.value.length" class="mx-auto max-w-[1320px] px-4 pt-14 sm:px-6">
        <div class="flex items-end justify-between gap-4">
          <HomeSectionHead :title="$t('home.recent.title')" :sub="$t('home.recent.sub')" />
          <button type="button" class="text-sm font-medium text-slate-500 hover:text-brand-700" @click="recent.clear()">{{ $t('home.recent.clear') }}</button>
        </div>
        <ul class="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          <li v-for="l in recent.items.value" :key="l.id" class="flex"><ListingCard :listing="l" compact class="w-full" /></li>
        </ul>
      </section>
    </ClientOnly>

    <!-- Audience banners -->
    <section class="mx-auto max-w-[1320px] px-4 py-14 sm:px-6">
      <div class="grid gap-4 md:grid-cols-2">
        <div class="relative overflow-hidden rounded-3xl bg-white p-8 ring-1 ring-slate-200/80">
          <PartArt kind="wheel" class="absolute -end-8 -bottom-8 w-52 opacity-60" />
          <span class="grid size-11 place-items-center rounded-full bg-slate-50 text-brand-600 ring-1 ring-slate-200"><Wrench class="size-5" :stroke-width="1.6" aria-hidden="true" /></span>
          <h2 class="mt-5 text-2xl font-semibold tracking-[-0.02em] text-ink">{{ $t('home.forGarages') }}</h2>
          <p class="mt-2 max-w-sm leading-relaxed text-slate-500">{{ $t('home.forGaragesText') }}</p>
          <NuxtLink to="/register" class="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-brand-600 px-6 text-sm font-medium text-white transition hover:bg-brand-700">
            {{ $t('home.audience.garageCta') }}<ArrowRight class="size-4 rtl:rotate-180" aria-hidden="true" />
          </NuxtLink>
        </div>
        <div class="relative overflow-hidden rounded-3xl bg-ink p-8 text-white">
          <PartArt kind="battery" class="absolute -end-6 -bottom-6 w-48 opacity-50" />
          <span class="grid size-11 place-items-center rounded-full bg-white/[0.06] text-[#fdba74] ring-1 ring-white/10"><Store class="size-5" :stroke-width="1.6" aria-hidden="true" /></span>
          <h2 class="mt-5 text-2xl font-semibold tracking-[-0.02em]">{{ $t('home.forSuppliers') }}</h2>
          <p class="mt-2 max-w-sm leading-relaxed text-white/60">{{ $t('home.forSuppliersText') }}</p>
          <NuxtLink to="/register" class="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-medium text-ink transition hover:bg-slate-100">
            {{ $t('home.nav.becomeSupplier') }}<ArrowRight class="size-4 rtl:rotate-180" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>
    </section>
  </div>
</template>
