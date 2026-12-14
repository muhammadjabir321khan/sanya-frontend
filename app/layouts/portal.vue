<script setup lang="ts">
import type { SupplierRfqSummary } from '~/types/api'
import {
  Bookmark, Bot, Boxes, Calculator, ReceiptText, ClipboardCheck, ClipboardList, Handshake, Camera, Car, Contact, Lightbulb, ChartColumn, ChartPie, Check, ChevronDown, FileText, Inbox, LayoutGrid, LifeBuoy, LogOut, MessagesSquare, Package, PanelLeftClose, Warehouse, Wrench,
  Moon, PanelLeftOpen, Plus, Settings, ShieldAlert, ShoppingBag, ShoppingCart, Star, Sun, Truck,
  ShieldCheck, Route as RouteIcon, Megaphone, Gift, Users, CreditCard,
} from 'lucide-vue-next'
import type { Component } from 'vue'

// Light (white) or dark glass theme, chosen from the header. Paint the page behind the layout to
// match, so overscroll never shows the wrong colour.
const { dark, toggle: toggleTheme } = usePortalTheme()
useHead({ bodyAttrs: { style: () => `background-color: ${dark.value ? '#08111f' : '#eef2f4'}` } })

/*
 * The signed-in portal: a floating sidebar on the start side and one large glass panel with a
 * header (business switcher, cart, notifications, language, account) and the page. The sidebar
 * follows the active company's capabilities and the member's permissions. On desktop it can be
 * collapsed to an icon rail (remembered in a cookie, toggled with Ctrl/⌘ B); on phones it is a
 * bottom bar.
 */
const auth = useAuthStore()
const api = useApi()
const route = useRoute()
const { t } = useI18n()

interface Item { to: string; label: string; icon: Component; exact?: boolean; badge?: number }
interface Group { label: string; items: Item[] }

const caps = computed(() => auth.company?.capabilities)

// New RFQs waiting for this supplier, shown on the rail (shares its cache with the RFQ pages).
const { data: rfqSummary } = await useAsyncData(
  () => `srfq-summary-${auth.company?.id}`,
  async () => (caps.value?.can_sell && auth.can('quotations.view') ? (await api<SupplierRfqSummary>('/supplier/rfqs/summary')).data : null),
  { watch: [() => auth.company?.id] },
)

// Purchases waiting for approval (roadmap B1): for approvers, everyone's; for others, their own.
const { data: approvals, refresh: refreshApprovals } = await useAsyncData(
  () => `approvals-summary-${auth.company?.id}`,
  async () => (caps.value?.can_buy && !auth.limited && auth.can('orders.view')
    ? (await api<{ pending: number; can_approve: boolean }>('/purchase-approvals/summary').catch(() => ({ data: { pending: 0, can_approve: false } }))).data
    : { pending: 0, can_approve: false }),
  { watch: [() => auth.company?.id] },
)
const approvalsItem = (): Item[] => (caps.value?.can_buy && auth.can('orders.view') && (approvals.value?.can_approve || approvals.value?.pending)
  ? [{ to: '/garage/approvals', label: t('nav.approvals'), icon: ClipboardCheck, badge: approvals.value?.pending || undefined }]
  : [])

// Message threads with something unread, per side (refreshed on navigation, so reading clears it).
const { data: unreadMessages, refresh: refreshUnread } = await useAsyncData(
  () => `msg-unread-${auth.company?.id}`,
  async () => {
    if (auth.limited || !auth.can('messages')) return { seller: 0, buyer: 0 }
    const count = async (path: string) => (await api<{ count: number }>(path).catch(() => ({ data: { count: 0 } }))).data.count
    return {
      seller: caps.value?.can_sell ? await count('/supplier/conversations/unread') : 0,
      buyer: caps.value?.can_buy ? await count('/conversations/unread') : 0,
    }
  },
  { watch: [() => auth.company?.id] },
)
watch(() => route.path, () => {
  if (!import.meta.client) return
  refreshUnread()
  refreshApprovals()
})

const groups = computed<Group[]>(() => {
  if (auth.limited) return []
  const c = caps.value
  const out: Group[] = []
  if (c?.can_sell) {
    const sell: Item[] = [
      { to: '/supplier', label: t('nav.overview'), icon: LayoutGrid, exact: true },
      { to: '/supplier/rfqs', label: t('nav.rfqs'), icon: Inbox, badge: rfqSummary.value?.new || undefined },
      { to: '/supplier/quotations', label: t('nav.quotations'), icon: FileText },
      { to: '/supplier/inventory', label: t('nav.inventory'), icon: Package },
      { to: '/supplier/warehouse', label: t('nav.warehouse'), icon: Warehouse },
      { to: '/supplier/agreed-prices', label: t('nav.agreedPrices'), icon: Handshake },
      { to: '/supplier/orders', label: t('nav.orders'), icon: ShoppingBag },
    ]
    if (auth.can('inventory.view')) sell.splice(sell.findIndex((i) => i.to === '/supplier/warehouse') + 1, 0, { to: '/purchase-invoices', label: t('nav.purchaseInvoices'), icon: ReceiptText })
    if (auth.can('messages')) sell.splice(2, 0, { to: '/supplier/messages', label: t('nav.messages'), icon: MessagesSquare, badge: unreadMessages.value?.seller || undefined })
    if (auth.can('orders.view')) sell.push({ to: '/supplier/cases', label: t('nav.cases'), icon: ShieldAlert }, { to: '/supplier/reviews', label: t('nav.reviews'), icon: Star })
    if (auth.can('reports.view')) sell.push({ to: '/supplier/insights', label: t('nav.insights'), icon: Lightbulb }, { to: '/supplier/reports', label: t('nav.reports'), icon: ChartColumn })
    if (auth.can('billing.manage')) sell.push({ to: '/supplier/sponsored', label: t('nav.sponsored'), icon: Megaphone })
    if (auth.can('billing.manage')) sell.push({ to: '/supplier/payments', label: t('nav.cardPayments'), icon: CreditCard }) // Stripe Connect
    if (auth.can('inventory.manage')) sell.push({ to: '/supplier/group-deals', label: t('nav.groupDeals'), icon: Users }) // roadmap B6
    sell.push({ to: '/rewards', label: t('nav.rewards'), icon: Gift }) // loyalty points (roadmap B5)
    out.push({ label: t('nav.groups.selling'), items: sell })
    const buy: Item[] = []
    if (c.can_buy && (auth.can('orders.create') || auth.can('rfqs.create'))) buy.push({ to: '/assistant', label: t('nav.assistant'), icon: Bot })
    if (c.can_buy && auth.can('orders.view')) buy.push({ to: '/garage/orders', label: t('nav.purchases'), icon: ShoppingCart }, ...approvalsItem(), { to: '/garage/cases', label: t('nav.myClaims'), icon: LifeBuoy })
    if (c.can_buy && auth.can('orders.view')) buy.push({ to: '/garage/warranties', label: t('nav.warranties'), icon: ShieldCheck }, { to: '/garage/saved', label: t('nav.saved'), icon: Bookmark })
    if (c.can_buy && auth.can('estimates.manage')) buy.push({ to: '/garage/estimates', label: t('nav.estimates'), icon: Calculator }, { to: '/garage/customers', label: t('nav.customers'), icon: Contact })
    if (c.can_buy && auth.can('jobs.manage')) buy.push({ to: '/garage/jobs', label: t('nav.jobs'), icon: ClipboardList })
    if (c.can_buy && auth.can('inventory.view')) buy.push({ to: '/garage/stock', label: t('nav.stock'), icon: Boxes })
    if (c.can_buy && !c.can_sell && auth.can('inventory.view')) buy.push({ to: '/purchase-invoices', label: t('nav.purchaseInvoices'), icon: ReceiptText })
    if (c.can_buy && auth.can('messages')) buy.push({ to: '/garage/messages', label: t('nav.buyerMessages'), icon: MessagesSquare, badge: unreadMessages.value?.buyer || undefined })
    if (c.can_buy && auth.can('reports.view')) buy.push({ to: '/garage/reports', label: t('nav.purchaseReports'), icon: ChartPie })
    if (buy.length) out.push({ label: t('nav.groups.buying'), items: buy })
  } else if (c?.can_buy) {
    const buy: Item[] = [
      { to: '/garage', label: t('nav.overview'), icon: LayoutGrid, exact: true },
      { to: '/garage/rfqs', label: t('nav.rfqs'), icon: Inbox },
      { to: '/garage/snap', label: t('nav.snap'), icon: Camera },
      ...(auth.can('orders.create') || auth.can('rfqs.create') ? [{ to: '/assistant', label: t('nav.assistant'), icon: Bot }] : []),
      { to: '/garage/orders', label: t('nav.orders'), icon: ShoppingBag },
      ...approvalsItem(),
      ...(auth.can('messages') ? [{ to: '/garage/messages', label: t('nav.messages'), icon: MessagesSquare, badge: unreadMessages.value?.buyer || undefined }] : []),
      { to: '/garage/cases', label: t('nav.cases'), icon: ShieldAlert },
      ...(auth.can('orders.view') ? [{ to: '/garage/warranties', label: t('nav.warranties'), icon: ShieldCheck }] : []),
      { to: '/garage/vehicles', label: t('nav.vehicles'), icon: Car },
      { to: '/garage/maintenance', label: t('nav.maintenance'), icon: Wrench },
      ...(auth.can('estimates.manage') ? [{ to: '/garage/estimates', label: t('nav.estimates'), icon: Calculator }, { to: '/garage/customers', label: t('nav.customers'), icon: Contact }] : []),
      ...(auth.can('jobs.manage') ? [{ to: '/garage/jobs', label: t('nav.jobs'), icon: ClipboardList }] : []),
      ...(auth.can('inventory.view') ? [{ to: '/garage/stock', label: t('nav.stock'), icon: Boxes }, { to: '/purchase-invoices', label: t('nav.purchaseInvoices'), icon: ReceiptText }] : []),
      ...(auth.can('orders.view') ? [{ to: '/garage/saved', label: t('nav.saved'), icon: Bookmark }] : []),
    ]
    if (auth.can('reports.view')) buy.push({ to: '/garage/reports', label: t('nav.reports'), icon: ChartColumn })
    if (auth.can('orders.create')) buy.push({ to: '/group-deals', label: t('nav.groupDeals'), icon: Users }) // roadmap B6
    buy.push({ to: '/rewards', label: t('nav.rewards'), icon: Gift }) // loyalty points (roadmap B5)
    out.push({ label: t('nav.groups.buying'), items: buy })
  }
  const driver = auth.company?.membership?.role === 'driver'
  const routesItem = { to: '/delivery/routes', label: driver ? t('nav.myRoute') : t('nav.routes'), icon: RouteIcon }
  if (c?.can_deliver) out.push({ label: t('nav.groups.delivery'), items: [{ to: '/delivery', label: t('nav.deliveries'), icon: Truck, exact: true }, routesItem] })
  // Supplier drivers deliver for their own company; its managers plan their routes.
  else if (c?.can_sell && driver) out.push({ label: t('nav.groups.delivery'), items: [{ to: '/delivery', label: t('nav.myDeliveries'), icon: Truck, exact: true }, routesItem] })
  else if (c?.can_sell && auth.can('orders.manage')) out.push({ label: t('nav.groups.delivery'), items: [routesItem] })
  return out
})

// Desktop sidebar: expanded with labels, or collapsed to icons. A cookie keeps the choice (and
// lets the server render the right width, so the page does not jump on load).
const collapsed = useCookie<boolean>('sp_sidebar_collapsed', { default: () => false, maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const toggleSidebar = () => (collapsed.value = !collapsed.value)
const onShortcut = (e: KeyboardEvent) => {
  if (e.key.toLowerCase() !== 'b' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
  if ((e.target as HTMLElement | null)?.closest('input,textarea,select,[contenteditable="true"]')) return
  e.preventDefault()
  toggleSidebar()
}
const isMac = ref(false)

// One floating tooltip for the collapsed sidebar, placed beside the hovered or focused item.
const tip = ref<{ label: string; style: Record<string, string> } | null>(null)
function showTip(e: Event) {
  const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-tip]')
  if (!el?.dataset.tip) return (tip.value = null)
  const r = el.getBoundingClientRect()
  const rtl = getComputedStyle(el).direction === 'rtl'
  tip.value = {
    label: el.dataset.tip,
    style: { top: `${r.top + r.height / 2}px`, ...(rtl ? { right: `${window.innerWidth - r.left + 12}px` } : { left: `${r.right + 12}px` }) },
  }
}
watch([collapsed, () => route.fullPath], () => (tip.value = null))

// A parts list page (/garage/lists/…) belongs to "Saved & lists".
const isActive = (item: Item) => (item.exact
  ? route.path === item.to
  : route.path === item.to || route.path.startsWith(`${item.to}/`) || (item.to === '/garage/saved' && route.path.startsWith('/garage/lists/')))

// Settings pages: one entry on the rail, and tabs above the page.
const settingsTabs = computed(() => {
  if (auth.limited) return []
  const items: { to: string; label: string }[] = []
  if (auth.company) {
    items.push({ to: '/settings/company', label: t('nav.company') })
    if (auth.can('members.manage')) items.push({ to: '/settings/team', label: t('nav.team') })
    items.push({ to: '/settings/branches', label: t('nav.branches') })
    if (auth.company.capabilities?.can_sell && auth.can('billing.manage')) items.push({ to: '/supplier/billing', label: t('nav.billing') })
  }
  if (auth.company && auth.can('accounting.manage')) items.push({ to: '/settings/accounting', label: t('nav.accounting') })
  if (auth.company && auth.can('developers.manage')) items.push({ to: '/settings/developers', label: t('nav.developers') })
  items.push({ to: '/settings/notifications', label: t('nav.notifications') }, { to: '/settings/privacy', label: t('nav.privacy') })
  return items
})
const inSettings = computed(() => settingsTabs.value.some((s) => route.path === s.to))
const settingsHome = computed(() => settingsTabs.value[0]?.to ?? '/settings/notifications')

// Menus
const menu = ref<'company' | 'account' | null>(null)
const menus = ref<HTMLElement | null>(null)
function toggle(m: 'company' | 'account') {
  menu.value = menu.value === m ? null : m
}
const closeOutside = (e: Event) => {
  if (menus.value && !menus.value.contains(e.target as Node)) menu.value = null
}
const closeOnEscape = (e: KeyboardEvent) => {
  if (e.key === 'Escape') menu.value = null
}
onMounted(() => {
  document.addEventListener('pointerdown', closeOutside)
  document.addEventListener('keydown', closeOnEscape)
  document.addEventListener('keydown', onShortcut)
  isMac.value = /Mac|iPhone|iPad/.test(navigator.platform)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeOutside)
  document.removeEventListener('keydown', closeOnEscape)
  document.removeEventListener('keydown', onShortcut)
})
watch(() => route.fullPath, () => (menu.value = null))

function switchTo(id: string) {
  auth.switchCompany(id)
  menu.value = null
  navigateTo(auth.homePath)
}

const initials = (name?: string | null) =>
  (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')
</script>

<template>
  <div class="min-h-screen" :class="dark ? 'glass glass-backdrop' : 'portal-light'">
    <div class="mx-auto flex max-w-[1600px] gap-4 p-3 pb-24 md:gap-5 md:p-5 md:pb-5">
      <!-- Sidebar (desktop): expanded with labels or collapsed to icons -->
      <aside
        v-if="groups.length || settingsTabs.length"
        class="glass-panel sticky top-5 hidden h-[calc(100vh-2.5rem)] shrink-0 flex-col rounded-[28px] transition-[width] duration-200 md:flex"
        :class="collapsed ? 'w-[68px] items-center p-2' : 'w-60 p-3'"
        @pointerover="showTip"
        @pointerleave="tip = null"
        @focusin="showTip"
        @focusout="tip = null"
        @scroll.capture="tip = null"
      >
        <NuxtLink to="/" class="mb-4 flex items-center gap-2.5" :class="collapsed ? 'justify-center pt-1' : 'px-1.5 pt-1'" :aria-label="$t('brand')">
          <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-950 text-accent-ink shadow-sm">
            <svg viewBox="0 0 24 24" class="size-5" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.6 1.9a2.8 2.8 0 0 1 2.8 0l7.2 4.15a2.8 2.8 0 0 1 1.4 2.43v8.3a2.8 2.8 0 0 1-1.4 2.42l-7.2 4.16a2.8 2.8 0 0 1-2.8 0l-7.2-4.16A2.8 2.8 0 0 1 2 16.78v-8.3a2.8 2.8 0 0 1 1.4-2.43l7.2-4.15ZM12 8a4.6 4.6 0 1 0 0 9.2A4.6 4.6 0 0 0 12 8Z" /></svg>
          </span>
          <span v-if="!collapsed" class="truncate text-lg font-semibold tracking-tight text-slate-950">{{ $t('brand') }}</span>
        </NuxtLink>

        <ScrollArea class="-mx-2 min-h-0 w-[calc(100%+1rem)] flex-1">
          <nav :aria-label="$t('nav.main')" class="flex flex-col gap-1 px-2 py-1" :class="{ 'items-center': collapsed }">
          <template v-for="(group, gi) in groups" :key="gi">
            <p v-if="!collapsed && (groups.length > 1 || group.items.length > 1)" class="px-3 pt-3 pb-1 text-[11px] font-medium tracking-wider text-slate-400 uppercase first:pt-0">{{ group.label }}</p>
            <span v-else-if="gi > 0" class="my-1.5 h-px w-6 shrink-0 bg-slate-200" aria-hidden="true" />
            <NuxtLink
              v-for="item in group.items"
              :key="item.to"
              :to="item.to"
              class="side-item"
              :class="[collapsed ? 'side-item-icon' : 'side-item-full', isActive(item) ? 'side-item-active' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-950']"
              :aria-label="collapsed ? item.label : undefined"
              :aria-current="isActive(item) ? 'page' : undefined"
              :data-tip="collapsed ? item.label : undefined"
            >
              <component :is="item.icon" class="size-[18px] shrink-0" :stroke-width="1.8" aria-hidden="true" />
              <span v-if="!collapsed" class="min-w-0 flex-1 truncate">{{ item.label }}</span>
              <span
                v-if="item.badge"
                class="grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[10px] leading-5 font-semibold text-accent-ink tabular-nums"
                :class="{ 'absolute -end-1 -top-1 min-w-4 px-1 leading-4': collapsed }"
              >{{ item.badge > 99 ? '99+' : item.badge }}</span>
            </NuxtLink>
          </template>
          </nav>
        </ScrollArea>

        <div class="mt-2 flex w-full flex-col gap-1 border-t border-slate-200 pt-2" :class="collapsed ? 'items-center' : ''">
          <NuxtLink
            v-if="settingsTabs.length"
            :to="settingsHome"
            class="side-item"
            :class="[collapsed ? 'side-item-icon' : 'side-item-full', inSettings ? 'side-item-active' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-950']"
            :aria-label="collapsed ? $t('nav.settings') : undefined"
            :data-tip="collapsed ? $t('nav.settings') : undefined"
          >
            <Settings class="size-[18px] shrink-0" :stroke-width="1.8" aria-hidden="true" />
            <span v-if="!collapsed" class="flex-1 truncate">{{ $t('nav.settings') }}</span>
          </NuxtLink>
          <button
            type="button"
            class="side-item text-slate-400 hover:bg-slate-100 hover:text-slate-950"
            :class="collapsed ? 'side-item-icon' : 'side-item-full'"
            :aria-label="collapsed ? $t('portal.expandSidebar') : $t('portal.collapseSidebar')"
            :aria-expanded="!collapsed"
            :data-tip="collapsed ? `${$t('portal.expandSidebar')} · ${isMac ? '⌘' : 'Ctrl'} B` : undefined"
            @click="toggleSidebar"
          >
            <PanelLeftOpen v-if="collapsed" class="size-[18px] shrink-0 rtl:-scale-x-100" :stroke-width="1.8" aria-hidden="true" />
            <PanelLeftClose v-else class="size-[18px] shrink-0 rtl:-scale-x-100" :stroke-width="1.8" aria-hidden="true" />
            <template v-if="!collapsed">
              <span class="flex-1 truncate text-start">{{ $t('portal.collapse') }}</span>
              <kbd class="rounded border border-slate-200 px-1 text-[10px] text-slate-400">{{ isMac ? '⌘' : 'Ctrl' }} B</kbd>
            </template>
          </button>
          <BuiltBy v-if="!collapsed" class="mt-2 px-3 text-slate-400" />
        </div>
      </aside>

      <!-- Tooltip for the collapsed sidebar, outside it so the scroll area never clips it -->
      <Teleport to="body">
        <div
          v-if="tip"
          role="tooltip"
          class="pointer-events-none fixed z-50 -translate-y-1/2 rounded-lg border border-white/10 bg-[#16212a] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white shadow-xl"
          :style="tip.style"
        >{{ tip.label }}</div>
      </Teleport>

      <!-- Bottom bar (phones) -->
      <nav
        v-if="groups.length || settingsTabs.length"
        :aria-label="$t('nav.main')"
        class="glass-panel fixed inset-x-3 bottom-3 z-30 flex items-center gap-1 overflow-x-auto rounded-full p-1.5 md:hidden"
      >
        <template v-for="(group, gi) in groups" :key="gi">
          <span v-if="gi > 0" class="mx-1 h-6 w-px shrink-0 bg-slate-200" aria-hidden="true" />
          <NuxtLink
            v-for="item in group.items"
            :key="item.to"
            :to="item.to"
            class="side-item side-item-icon"
            :class="isActive(item) ? 'side-item-active' : 'text-slate-500'"
            :aria-label="item.label"
            :aria-current="isActive(item) ? 'page' : undefined"
          >
            <component :is="item.icon" class="size-[18px]" :stroke-width="1.8" aria-hidden="true" />
            <span v-if="item.badge" class="absolute -end-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] leading-4 font-semibold text-accent-ink tabular-nums">{{ item.badge > 9 ? '9+' : item.badge }}</span>
          </NuxtLink>
        </template>
        <span class="mx-1 h-6 w-px shrink-0 bg-slate-200" aria-hidden="true" />
        <NuxtLink v-if="settingsTabs.length" :to="settingsHome" class="side-item side-item-icon" :class="inSettings ? 'side-item-active' : 'text-slate-500'" :aria-label="$t('nav.settings')">
          <Settings class="size-[18px]" :stroke-width="1.8" aria-hidden="true" />
        </NuxtLink>
      </nav>

      <!-- Main glass panel -->
      <div class="glass-panel min-w-0 flex-1 rounded-[28px] bg-slate-50 p-4 md:p-7">
        <header ref="menus" class="mb-6 flex flex-wrap items-center gap-3">
          <NuxtLink to="/" class="flex items-center gap-2.5" :class="{ 'md:hidden': groups.length || settingsTabs.length }" :aria-label="$t('brand')">
            <span class="grid size-9 place-items-center rounded-xl bg-slate-950 text-accent-ink shadow-sm">
              <svg viewBox="0 0 24 24" class="size-5" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.6 1.9a2.8 2.8 0 0 1 2.8 0l7.2 4.15a2.8 2.8 0 0 1 1.4 2.43v8.3a2.8 2.8 0 0 1-1.4 2.42l-7.2 4.16a2.8 2.8 0 0 1-2.8 0l-7.2-4.16A2.8 2.8 0 0 1 2 16.78v-8.3a2.8 2.8 0 0 1 1.4-2.43l7.2-4.15ZM12 8a4.6 4.6 0 1 0 0 9.2A4.6 4.6 0 0 0 12 8Z" /></svg>
            </span>
            <span class="hidden text-xl font-semibold tracking-tight text-slate-950 sm:inline">{{ $t('brand') }}</span>
          </NuxtLink>

          <!-- Business switcher -->
          <div v-if="auth.company && !auth.limited" class="relative">
            <button
              type="button"
              class="flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 ps-1 pe-3 text-sm text-slate-800 transition hover:bg-slate-200"
              :aria-expanded="menu === 'company'"
              aria-haspopup="menu"
              @click="toggle('company')"
            >
              <span class="grid size-7 place-items-center rounded-full bg-brand-600 text-[11px] font-semibold text-slate-950">{{ initials(auth.company.name) }}</span>
              <span class="max-w-[12rem] truncate font-medium">{{ auth.company.name }}</span>
              <ChevronDown class="size-4 text-slate-500" aria-hidden="true" />
            </button>
            <div v-if="menu === 'company'" role="menu" class="menu start-0 w-72">
              <p class="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wide text-slate-400 uppercase">{{ $t('portal.switchCompany') }}</p>
              <button
                v-for="c in auth.companies"
                :key="c.id"
                type="button"
                role="menuitemradio"
                :aria-checked="c.id === auth.company.id"
                class="menu-item"
                @click="switchTo(c.id)"
              >
                <span class="grid size-7 shrink-0 place-items-center rounded-full bg-slate-200 text-[11px] font-semibold">{{ initials(c.name) }}</span>
                <span class="min-w-0 flex-1 truncate">{{ c.name }}</span>
                <Check v-if="c.id === auth.company.id" class="size-4 text-accent" aria-hidden="true" />
              </button>
              <div class="my-1 h-px bg-slate-200" />
              <NuxtLink to="/onboarding/company" class="menu-item text-slate-600" role="menuitem">
                <Plus class="size-4" aria-hidden="true" /> {{ $t('portal.addBusiness') }}
              </NuxtLink>
            </div>
          </div>

          <div class="ms-auto flex items-center gap-1">
            <template v-if="!auth.limited">
              <CartLink />
              <NotificationBell />
            </template>
            <button
              type="button"
              class="grid size-9 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              :aria-label="dark ? $t('portal.lightMode') : $t('portal.darkMode')"
              :title="dark ? $t('portal.lightMode') : $t('portal.darkMode')"
              @click="toggleTheme"
            >
              <Sun v-if="dark" class="size-[18px]" aria-hidden="true" />
              <Moon v-else class="size-[18px]" aria-hidden="true" />
            </button>
            <LocaleSwitcher />

            <!-- Account -->
            <div class="relative ms-1">
              <button
                type="button"
                class="grid size-9 place-items-center rounded-full bg-gradient-to-br from-orange-300 to-amber-200 text-xs font-semibold text-[#0b1628] ring-2 ring-slate-200 transition hover:ring-slate-300"
                :aria-label="$t('portal.account')"
                :aria-expanded="menu === 'account'"
                aria-haspopup="menu"
                @click="toggle('account')"
              >
                {{ initials(auth.user?.name) }}
              </button>
              <div v-if="menu === 'account'" role="menu" class="menu end-0 w-64">
                <div class="px-3 py-2">
                  <p class="truncate text-sm font-medium text-slate-950">{{ auth.user?.name }}</p>
                  <p class="truncate text-xs text-slate-500">{{ auth.user?.email }}</p>
                </div>
                <div class="my-1 h-px bg-slate-200" />
                <NuxtLink v-for="s in settingsTabs" :key="s.to" :to="s.to" class="menu-item" role="menuitem">{{ s.label }}</NuxtLink>
                <div class="my-1 h-px bg-slate-200" />
                <button type="button" class="menu-item text-slate-600" role="menuitem" @click="auth.logout()">
                  <LogOut class="size-4" aria-hidden="true" /> {{ $t('nav.logout') }}
                </button>
              </div>
            </div>
          </div>
        </header>

        <AccountBanners />

        <nav v-if="inSettings" :aria-label="$t('nav.settings')" class="mb-6 flex gap-1 overflow-x-auto rounded-full border border-slate-200 bg-slate-50 p-1 md:w-fit">
          <NuxtLink
            v-for="s in settingsTabs"
            :key="s.to"
            :to="s.to"
            class="rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition"
            :class="route.path === s.to ? 'bg-slate-200 font-medium text-slate-950' : 'text-slate-500 hover:text-slate-950'"
          >
            {{ s.label }}
          </NuxtLink>
        </nav>

        <main>
          <slot />
        </main>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference "~/assets/css/main.css";

.side-item {
  @apply relative flex shrink-0 items-center rounded-xl text-sm transition;
}
.side-item-icon {
  @apply size-10 justify-center rounded-full;
}
.side-item-full {
  @apply h-10 w-full gap-3 px-3;
}
.side-item-active {
  @apply bg-slate-200 font-medium text-slate-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)];
}
.portal-light .side-item-active {
  @apply bg-brand-50 text-brand-700 shadow-none;
}
.menu {
  @apply absolute top-full z-40 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-popover p-1 shadow-2xl backdrop-blur-xl;
}
.menu-item {
  @apply flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm text-slate-800 transition hover:bg-slate-200;
}
</style>
