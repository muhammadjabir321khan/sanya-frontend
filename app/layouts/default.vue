<script setup lang="ts">
import {
  ArrowRight, BadgeCheck, ChevronDown, CircleUserRound, FileText, Globe, HandCoins, LayoutGrid, Package, Search, ShoppingCart, Truck,
} from 'lucide-vue-next'

/*
 * Public marketplace frame: an announcement bar, the main header (logo, category search,
 * requests, orders, cart, account), a category navigation row with a mega menu, and a
 * multi-column footer. White and orange on light pages, with navy text.
 */
const auth = useAuthStore()
const cart = useCartStore()
const route = useRoute()
const { t } = useI18n()

const { data: categories } = await usePartCategories()

// ---- search (category + text) ----
const q = ref(typeof route.query.q === 'string' ? route.query.q : '')
const searchCategory = ref(typeof route.query.category === 'string' ? route.query.category : '')
watch(() => route.query.q, (v) => { q.value = typeof v === 'string' ? v : '' })
function search() {
  const query: Record<string, string> = {}
  if (q.value.trim()) query.q = q.value.trim()
  if (searchCategory.value) query.category = searchCategory.value
  navigateTo({ path: '/products', query })
}

// ---- where "Requests" and "Orders" go for this account ----
const caps = computed(() => auth.company?.capabilities)
const requestsPath = computed(() => {
  if (!auth.isLoggedIn) return { path: '/login', query: { redirect: '/garage/rfqs' } }
  return caps.value?.can_buy ? '/garage/rfqs' : caps.value?.can_sell ? '/supplier/rfqs' : auth.homePath
})
const ordersPath = computed(() => {
  if (!auth.isLoggedIn) return { path: '/login', query: { redirect: '/garage/orders' } }
  return caps.value?.can_buy ? '/garage/orders' : caps.value?.can_sell ? '/supplier/orders' : auth.homePath
})

// ---- category mega menu ----
const megaOpen = ref(false)
const megaActive = ref<string>('')
// Hover opens the menu; a click right after must not close it again, so remember how it opened.
const megaBy = ref<'hover' | 'click'>('hover')
const activeCategory = computed(() => categories.value.find((c) => c.slug === megaActive.value) ?? categories.value[0])
function openMega(by: 'hover' | 'click' = 'hover') {
  if (!megaOpen.value || by === 'click') megaBy.value = by
  megaOpen.value = true
  if (!megaActive.value) megaActive.value = categories.value[0]?.slug ?? ''
}
watch(() => route.fullPath, () => { megaOpen.value = false })
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') megaOpen.value = false
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const nav = [
  { to: '/products', label: 'home.nav.featured' },
  { to: { path: '/products', query: { sort: 'newest' } }, label: 'home.nav.newArrivals' },
  { to: '/suppliers', label: 'home.nav.suppliers' },
  { to: '/group-deals', label: 'nav.groupDeals', wide: true },
  { to: '/parts', label: 'parts.title' },
  { to: '/cross-reference', label: 'home.nav.crossRef' },
  { to: { path: '/garage/rfqs/new' }, label: 'home.nav.rfq' },
  { to: '/how-it-works', label: 'home.nav.services', wide: true },
  { to: '/pricing', label: 'nav.pricing', wide: true },
]

// Router "active" ignores the query, so /products would light up both "Featured" and "New arrivals".
function navActive(to: string | { path: string; query?: Record<string, string> }) {
  const path = typeof to === 'string' ? to : to.path
  const sort = typeof to === 'string' ? undefined : to.query?.sort
  if (route.path !== path) return false
  return path !== '/products' || (route.query.sort === 'newest') === (sort === 'newest')
}

const promos = computed(() => [
  { icon: BadgeCheck, text: t('home.bar.verified') },
  { icon: HandCoins, text: t('home.bar.payment') },
  { icon: Truck, text: t('home.bar.free') },
])

// ---- footer sign-up box (goes to registration with the email filled in) ----
const signupEmail = ref('')
function signup() {
  navigateTo({ path: '/register', query: signupEmail.value.trim() ? { email: signupEmail.value.trim() } : {} })
}
</script>

<template>
  <div class="flex min-h-screen flex-col bg-white">
    <!-- Announcement bar -->
    <div class="bg-ink text-xs text-white/75">
      <div class="mx-auto flex h-9 max-w-[1320px] items-center gap-6 px-4 sm:px-6">
        <ul class="flex min-w-0 items-center gap-6 overflow-hidden">
          <li v-for="(p, i) in promos" :key="i" class="items-center gap-1.5 whitespace-nowrap" :class="i === 0 ? 'flex' : 'hidden lg:flex'">
            <component :is="p.icon" class="size-3.5 text-[#fb923c]" aria-hidden="true" />{{ p.text }}
          </li>
        </ul>
        <div class="ms-auto flex shrink-0 items-center gap-4">
          <NuxtLink to="/register" class="hidden font-medium text-white hover:text-[#fdba74] sm:inline">{{ $t('home.nav.becomeSupplier') }}</NuxtLink>
          <NuxtLink to="/how-it-works" class="hidden hover:text-white md:inline">{{ $t('home.bar.help') }}</NuxtLink>
          <span class="hidden items-center gap-1 sm:inline-flex" :title="$t('home.bar.currencyNote')">
            <span class="font-semibold text-white">AED</span><span class="sr-only">{{ $t('home.bar.currencyNote') }}</span>
          </span>
          <LanguageLink />
        </div>
      </div>
    </div>

    <!-- Main header -->
    <header class="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xl">
      <div class="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:flex-nowrap">
        <NuxtLink to="/" class="flex shrink-0 items-center gap-2.5" :aria-label="$t('brand')">
          <AuthLogo tone="orange" />
          <span class="text-xl font-semibold tracking-[-0.02em] text-ink">{{ $t('brand') }}</span>
        </NuxtLink>

        <form role="search" class="order-last flex h-11 w-full min-w-0 items-stretch overflow-hidden rounded-full border border-slate-200 bg-slate-50 transition focus-within:border-slate-300 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgb(234_88_12/0.10)] lg:order-none lg:flex-1" @submit.prevent="search">
          <label class="sr-only" for="header-category">{{ $t('home.searchIn') }}</label>
          <div class="relative hidden shrink-0 border-e border-slate-200 sm:block">
            <select id="header-category" v-model="searchCategory" class="h-full appearance-none bg-transparent ps-5 pe-9 text-sm text-slate-700 outline-none">
              <option value="">{{ $t('parts.allCategories') }}</option>
              <option v-for="c in categories" :key="c.slug" :value="c.slug">{{ c.name }}</option>
            </select>
            <ChevronDown class="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          </div>
          <input
            v-model="q"
            type="search"
            class="min-w-0 flex-1 bg-transparent px-4 text-[15px] text-ink outline-none placeholder:text-slate-400"
            :placeholder="$t('home.searchPlaceholder')"
            :aria-label="$t('home.search')"
          >
          <button class="m-1 inline-flex items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white transition hover:bg-ink-2 sm:px-6">
            <Search class="size-4" aria-hidden="true" /><span>{{ $t('home.search') }}</span>
          </button>
        </form>

        <nav class="ms-auto flex shrink-0 items-center gap-1 lg:ms-0" :aria-label="$t('home.nav.account')">
          <NuxtLink :to="requestsPath" class="hdr-action">
            <FileText class="size-5" aria-hidden="true" /><span class="hdr-label">{{ $t('home.nav.requests') }}</span>
          </NuxtLink>
          <NuxtLink :to="ordersPath" class="hdr-action">
            <Package class="size-5" aria-hidden="true" /><span class="hdr-label">{{ $t('home.nav.orders') }}</span>
          </NuxtLink>
          <NuxtLink :to="auth.isLoggedIn ? '/cart' : { path: '/login', query: { redirect: '/cart' } }" class="hdr-action relative">
            <ShoppingCart class="size-5" aria-hidden="true" /><span class="hdr-label">{{ $t('nav.cart') }}</span>
            <span v-if="cart.count" class="absolute top-0.5 start-6 min-w-4 rounded-full bg-brand-600 px-1 text-center text-[10px] leading-4 font-semibold text-white">{{ cart.count }}</span>
          </NuxtLink>
          <div class="mx-2 hidden h-8 w-px bg-slate-200 sm:block" aria-hidden="true" />
          <NuxtLink v-if="auth.isLoggedIn" :to="auth.homePath" class="flex items-center gap-2 rounded-full py-1 ps-1 pe-3 transition hover:bg-slate-100">
            <CircleUserRound class="size-7 text-slate-400" :stroke-width="1.5" aria-hidden="true" />
            <span class="hidden text-start leading-tight sm:block">
              <span class="block text-[11px] text-slate-500">{{ $t('home.nav.hello') }}</span>
              <span class="block max-w-32 truncate text-sm font-semibold text-ink">{{ auth.company?.name ?? auth.user?.name }}</span>
            </span>
          </NuxtLink>
          <template v-else>
            <NuxtLink to="/login" class="hidden items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold text-ink transition hover:bg-slate-100 sm:inline-flex">
              <CircleUserRound class="size-5 text-slate-500" aria-hidden="true" />{{ $t('nav.login') }}
            </NuxtLink>
            <NuxtLink to="/register" class="inline-flex h-10 items-center rounded-full bg-brand-600 px-5 text-sm font-medium text-white transition hover:bg-brand-700">{{ $t('nav.register') }}</NuxtLink>
          </template>
        </nav>
      </div>

      <!-- Category navigation -->
      <div class="relative border-t border-slate-100" @mouseleave="megaOpen = false">
        <div class="mx-auto flex h-11 max-w-[1320px] items-center gap-1 overflow-x-auto px-4 text-sm sm:px-6">
          <button
            type="button"
            class="me-2 inline-flex h-8 shrink-0 items-center gap-2 rounded-full bg-ink px-4 font-medium text-white"
            :aria-expanded="megaOpen"
            aria-controls="mega-menu"
            @click="megaOpen && megaBy === 'click' ? (megaOpen = false) : openMega('click')"
            @mouseenter="openMega()"
          >
            <LayoutGrid class="size-4" aria-hidden="true" />{{ $t('home.nav.allCategories') }}<ChevronDown class="size-3.5 transition" :class="megaOpen ? 'rotate-180' : ''" aria-hidden="true" />
          </button>
          <NuxtLink v-for="l in nav" :key="l.label" :to="l.to" class="sub-link" active-class="" exact-active-class="" :class="{ 'sub-link-wide': l.wide, 'sub-link-on': navActive(l.to) }" :aria-current="navActive(l.to) ? 'page' : undefined" @mouseenter="megaOpen = false">{{ $t(l.label) }}</NuxtLink>
          <NuxtLink to="/register" class="ms-auto hidden shrink-0 items-center gap-1 font-medium text-brand-700 hover:text-brand-600 lg:inline-flex">
            {{ $t('home.nav.becomeSupplier') }}<ArrowRight class="size-4 rtl:rotate-180" aria-hidden="true" />
          </NuxtLink>
        </div>

        <!-- Mega menu -->
        <Transition enter-from-class="opacity-0 -translate-y-1" leave-to-class="opacity-0 -translate-y-1" enter-active-class="transition duration-150" leave-active-class="transition duration-100">
          <div v-if="megaOpen && categories.length" id="mega-menu" class="absolute inset-x-0 top-full z-50 border-t border-slate-100 bg-white shadow-[0_24px_48px_-20px_rgb(11_22_40/0.3)]">
            <div class="mx-auto grid max-w-[1320px] grid-cols-[260px_1fr_280px] gap-6 px-4 py-5 sm:px-6">
              <ul class="border-e border-slate-100 pe-3">
                <li v-for="c in categories" :key="c.slug">
                  <NuxtLink
                    :to="{ path: '/products', query: { category: c.slug } }"
                    class="flex items-center justify-between rounded-lg px-3 py-2 text-sm transition"
                    :class="activeCategory?.slug === c.slug ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700 hover:bg-slate-50'"
                    @mouseenter="megaActive = c.slug"
                    @focus="megaActive = c.slug"
                  >
                    {{ c.name }}<ChevronDown class="size-3.5 -rotate-90 opacity-50 rtl:rotate-90" aria-hidden="true" />
                  </NuxtLink>
                </li>
              </ul>
              <div v-if="activeCategory">
                <p class="text-lg font-bold text-ink">{{ activeCategory.name }}</p>
                <div class="mt-4 grid grid-cols-3 gap-3">
                  <NuxtLink
                    v-for="ch in activeCategory.children"
                    :key="ch.slug"
                    :to="{ path: '/products', query: { category: ch.slug } }"
                    class="group flex items-center gap-3 rounded-xl border border-slate-100 p-2.5 transition hover:border-brand-200 hover:bg-brand-50/50"
                  >
                    <span class="grid size-12 shrink-0 place-items-center rounded-lg bg-slate-50"><PartArt :kind="ch.slug" class="size-10" /></span>
                    <span class="text-sm font-medium text-slate-800 group-hover:text-brand-700">{{ ch.name }}</span>
                  </NuxtLink>
                </div>
                <NuxtLink :to="{ path: '/products', query: { category: activeCategory.slug } }" class="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
                  {{ $t('home.nav.viewAllIn', { name: activeCategory.name }) }}<ArrowRight class="size-4 rtl:rotate-180" aria-hidden="true" />
                </NuxtLink>
              </div>
              <NuxtLink to="/garage/rfqs/new" class="relative flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-ink to-[#1e2b45] p-5 text-white">
                <PartArt :kind="activeCategory?.slug" class="absolute -end-6 -bottom-4 w-40 opacity-90" />
                <span class="text-xs font-semibold tracking-wider text-[#fdba74] uppercase">{{ $t('home.nav.rfq') }}</span>
                <span class="mt-2 max-w-[11rem] text-lg leading-snug font-bold">{{ $t('home.mega.title') }}</span>
                <span class="mt-auto inline-flex items-center gap-1 pt-6 text-sm font-semibold text-[#fdba74]">{{ $t('home.mega.cta') }}<ArrowRight class="size-4 rtl:rotate-180" aria-hidden="true" /></span>
              </NuxtLink>
            </div>
          </div>
        </Transition>
      </div>
    </header>

    <main class="flex-1">
      <slot />
    </main>

    <!-- Footer -->
    <footer class="relative mt-auto overflow-hidden bg-ink text-sm text-white/55">
      <div aria-hidden="true" class="pointer-events-none absolute inset-0 bg-[radial-gradient(36rem_18rem_at_100%_0%,rgb(249_115_22/0.12),transparent_70%)]" />
      <div class="relative mx-auto max-w-[1320px] px-4 pt-12 sm:px-6">
        <div class="flex flex-col gap-5 rounded-3xl bg-white/[0.03] p-6 ring-1 ring-white/[0.07] md:flex-row md:items-center md:p-8">
          <div class="flex-1">
            <p class="text-xl font-semibold tracking-[-0.02em] text-white">{{ $t('home.footer.signupTitle') }}</p>
            <p class="mt-1 text-white/50">{{ $t('home.footer.signupText') }}</p>
          </div>
          <form class="flex w-full max-w-md gap-2" @submit.prevent="signup">
            <label for="footer-email" class="sr-only">{{ $t('auth.email') }}</label>
            <input id="footer-email" v-model="signupEmail" type="email" autocomplete="email" class="h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-white/[0.04] px-5 text-white outline-none placeholder:text-white/35 focus:border-white/30" :placeholder="$t('home.footer.emailPlaceholder')">
            <button class="h-11 shrink-0 rounded-full bg-brand-600 px-6 font-medium text-white transition hover:bg-[#f26a1b]">{{ $t('nav.register') }}</button>
          </form>
        </div>
      </div>

      <div class="relative mx-auto grid max-w-[1320px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div>
          <NuxtLink to="/" class="flex items-center gap-2.5" :aria-label="$t('brand')">
            <AuthLogo tone="orange" />
            <span class="text-lg font-semibold tracking-[-0.02em] text-white">{{ $t('brand') }}</span>
          </NuxtLink>
          <p class="mt-4 max-w-xs leading-relaxed">{{ $t('home.footerAbout') }}</p>
          <p class="mt-5 inline-flex items-center gap-2 text-xs text-white/45">
            <span class="size-1.5 rounded-full bg-[#fb923c]" aria-hidden="true" />{{ $t('home.coverage') }}
          </p>
        </div>
        <nav v-for="col in [
          { title: 'home.footer.marketplace', links: [
            { to: '/products', label: 'home.nav.featured' },
            { to: { path: '/products', query: { sort: 'newest' } }, label: 'home.nav.newArrivals' },
            { to: '/suppliers', label: 'home.nav.suppliers' },
            { to: '/group-deals', label: 'nav.groupDeals' },
            { to: '/parts', label: 'parts.title' },
            { to: '/cross-reference', label: 'home.nav.crossRef' },
          ] },
          { title: 'home.footer.buyers', links: [
            { to: '/how-it-works#buyers', label: 'home.footer.buyerGuide' },
            { to: '/garage/rfqs/new', label: 'home.nav.rfq' },
            { to: '/how-it-works#protection', label: 'home.footer.protection' },
            { to: '/garage/orders', label: 'home.nav.orders' },
          ] },
          { title: 'home.footer.suppliers', links: [
            { to: '/register', label: 'home.nav.becomeSupplier' },
            { to: '/how-it-works#suppliers', label: 'home.footer.supplierGuide' },
            { to: '/pricing', label: 'nav.pricing' },
            { to: '/login', label: 'home.footer.supplierLogin' },
          ] },
          { title: 'home.footer.help', links: [
            { to: '/how-it-works#faq', label: 'home.footer.helpCenter' },
            { to: '/how-it-works#contact', label: 'home.footer.contact' },
            { to: '/developers', label: 'nav.developers' },
            { to: '/legal/terms', label: 'legal.terms' },
            { to: '/legal/privacy', label: 'legal.privacy' },
          ] },
        ]" :key="col.title" :aria-label="$t(col.title)">
          <p class="mb-4 text-[11px] font-medium tracking-[0.14em] text-white/35 uppercase">{{ $t(col.title) }}</p>
          <ul class="space-y-2.5">
            <li v-for="l in col.links" :key="l.label"><NuxtLink :to="l.to" class="text-white/65 transition hover:text-white">{{ $t(l.label) }}</NuxtLink></li>
          </ul>
        </nav>
      </div>

      <div class="relative border-t border-white/[0.06]">
        <div class="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-5 text-xs text-white/40 sm:px-6">
          <p>© {{ new Date().getFullYear() }} {{ $t('brand') }} · {{ $t('home.madeIn') }}</p>
          <p class="inline-flex items-center gap-1.5"><Globe class="size-3.5" aria-hidden="true" />{{ $t('home.bar.currencyNote') }}</p>
          <p class="ms-auto inline-flex items-center gap-1.5"><HandCoins class="size-3.5" aria-hidden="true" />{{ $t('home.bar.payment') }}</p>
          <BuiltBy tone="dark" class="text-white/60" />
        </div>
      </div>
    </footer>
  </div>
</template>

<style scoped>
@reference "~/assets/css/main.css";

.hdr-action {
  @apply flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-ink;
}
.hdr-label {
  @apply hidden text-[11px] font-medium md:block;
}
.sub-link {
  @apply inline-flex h-8 shrink-0 items-center rounded-full px-3 whitespace-nowrap text-slate-600 transition hover:bg-slate-100 hover:text-ink;
}
/* Guide links also live in the footer: drop them from the bar when it is too narrow for all. */
@media (width < 96rem) {
  .sub-link-wide {
    display: none;
  }
}
.sub-link-on {
  @apply bg-slate-100 text-ink;
}
</style>
