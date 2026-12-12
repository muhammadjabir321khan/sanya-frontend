<script setup lang="ts">
import { BadgeCheck, Bookmark, Car, ChevronRight, Handshake, ListChecks, MapPin, Plus, Star, ThumbsUp } from 'lucide-vue-next'
import type { BuyerAgreedPrice, PartsListDetail, PartsListSummary, Vehicle } from '~/types/api'

// Parts lists and saved suppliers, shared by the whole garage team.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const route = useRoute()
const router = useRouter()
useSeoMeta({ title: () => t('saved.title'), robots: 'noindex' })

const tab = computed({
  get: () => (['suppliers', 'prices'].includes(route.query.tab as string) ? route.query.tab : 'lists') as 'lists' | 'suppliers' | 'prices',
  set: (v) => router.replace({ query: { ...route.query, tab: v === 'lists' ? undefined : v } }),
})

const { data: lists, refresh } = await useAsyncData('parts-lists', async () => (await api<PartsListSummary[]>('/parts-lists')).data, { default: () => [] })
const { data: vehicles } = await useAsyncData('saved-vehicles', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })
const saved = useSavedSuppliers()
await saved.load(true)

// Prices suppliers agreed with this company (roadmap A12).
const { data: agreed } = await useAsyncData('buyer-agreed-prices', async () => (await api<BuyerAgreedPrice[]>('/agreed-prices').catch(() => ({ data: [] as BuyerAgreedPrice[] }))).data, { default: () => [] })

const tabs = computed(() => [
  { value: 'lists' as const, label: t('saved.lists'), count: lists.value.length || null },
  { value: 'suppliers' as const, label: t('saved.suppliers'), count: saved.items.value?.length || null },
  { value: 'prices' as const, label: t('procure.agreed.tab'), count: agreed.value.length || null },
])

const preferBusy = ref('')
async function prefer(slug: string, value: boolean) {
  preferBusy.value = slug
  try {
    await saved.setPreferred(slug, value)
  } finally {
    preferBusy.value = ''
  }
}
const money = (v: string) => formatMoney(v, locale.value)

// New list
const form = reactive({ name: '', vehicle_id: '' })
const busy = ref(false)
const failure = ref('')
async function create() {
  busy.value = true
  failure.value = ''
  try {
    const res = await api<PartsListDetail>('/parts-lists', { method: 'POST', body: { name: form.name.trim(), vehicle_id: form.vehicle_id || null } })
    await navigateTo(`/garage/lists/${res.data.id}`)
  } catch (e) {
    const err = toApiError(e)
    failure.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = false
  }
}
const when = (iso: string | null) => (iso ? messageTime(iso, locale.value, t) : '')
</script>

<template>
  <div>
    <PageHeader :title="$t('saved.title')" :description="$t('saved.intro')">
      <template #actions>
        <SegmentedTabs v-model="tab" :tabs="tabs" :label="$t('saved.title')" />
      </template>
    </PageHeader>

    <!-- Parts lists -->
    <div v-if="tab === 'lists'" class="space-y-5">
      <form class="glass-panel grid gap-3 rounded-2xl p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" @submit.prevent="create">
        <div>
          <label class="label" for="list-name">{{ $t('saved.newListName') }}</label>
          <input id="list-name" v-model="form.name" class="input" maxlength="120" required :placeholder="$t('saved.namePlaceholder')">
        </div>
        <div>
          <label class="label" for="list-vehicle">{{ $t('saved.forVehicle') }}</label>
          <select id="list-vehicle" v-model="form.vehicle_id" class="input">
            <option value="">{{ $t('saved.anyVehicle') }}</option>
            <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.title }}</option>
          </select>
        </div>
        <button class="btn-primary" :disabled="busy || form.name.trim().length < 2"><Plus class="size-4" />{{ $t('saved.createList') }}</button>
        <p v-if="failure" class="field-error sm:col-span-3">{{ failure }}</p>
      </form>

      <EmptyState v-if="!lists.length" :icon="ListChecks" :title="$t('saved.noLists')" :description="$t('saved.noListsHint')" class="glass-panel rounded-2xl" />
      <ul v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="l in lists" :key="l.id">
          <NuxtLink :to="`/garage/lists/${l.id}`" class="glass-panel group flex h-full flex-col gap-3 rounded-2xl p-5 transition hover:border-brand-300">
            <span class="flex items-start gap-3">
              <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><ListChecks class="size-5" /></span>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold text-slate-950">{{ l.name }}</span>
                <span class="block text-sm text-slate-500">{{ $t('saved.items', { n: l.item_count }, l.item_count) }}</span>
              </span>
              <ChevronRight class="size-5 text-slate-400 transition group-hover:translate-x-0.5 rtl:rotate-180" />
            </span>
            <span class="mt-auto flex items-center gap-2 text-xs text-slate-500">
              <span v-if="l.vehicle" class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-700"><Car class="size-3.5" />{{ l.vehicle.nickname || l.vehicle.title }}</span>
              <span class="ms-auto">{{ when(l.updated_at) }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </div>

    <!-- Agreed prices -->
    <div v-else-if="tab === 'prices'" class="space-y-3">
      <p class="text-sm text-slate-600">{{ $t('procure.agreed.buyerIntro') }}</p>
      <EmptyState v-if="!agreed.length" :icon="Handshake" :title="$t('procure.agreed.buyerEmpty')" :description="$t('procure.agreed.buyerEmptyHint')" class="glass-panel rounded-2xl" />
      <div v-else class="glass-panel overflow-x-auto rounded-2xl">
        <table class="dt min-w-[640px]">
          <thead>
            <tr>
              <th class="text-start">{{ $t('procure.agreed.col.product') }}</th>
              <th class="text-start">{{ $t('procure.agreed.col.supplier') }}</th>
              <th class="text-end">{{ $t('procure.agreed.col.listPrice') }}</th>
              <th class="text-end">{{ $t('procure.agreed.col.yourPrice') }}</th>
              <th class="text-end">{{ $t('procure.agreed.col.until') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in agreed" :key="a.id">
              <td>
                <NuxtLink :to="`/products/${a.listing.id}`" class="font-medium hover:underline">{{ a.listing.title }}</NuxtLink>
                <p class="text-xs text-slate-500">
                  <span v-if="a.listing.oem_number" class="font-mono" dir="ltr">{{ a.listing.oem_number }}</span>
                  <span v-if="!a.listing.available"> · {{ $t('procure.agreed.unavailable') }}</span>
                </p>
              </td>
              <td><NuxtLink :to="`/suppliers/${a.supplier.slug}`" class="hover:underline">{{ a.supplier.name }}</NuxtLink></td>
              <td class="text-end tabular-nums text-slate-500 line-through" dir="ltr">{{ money(a.listing.list_price) }}</td>
              <td class="text-end font-semibold tabular-nums" dir="ltr">{{ money(a.price) }}</td>
              <td class="text-end">{{ formatDay(a.valid_until, locale) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Saved suppliers -->
    <div v-else class="space-y-3">
      <p v-if="saved.items.value?.length" class="text-sm text-slate-600">{{ $t('procure.preferred.intro') }}</p>
      <EmptyState v-if="!saved.items.value?.length" :icon="Bookmark" :title="$t('saved.noSuppliers')" :description="$t('saved.noSuppliersHint')" class="glass-panel rounded-2xl">
        <NuxtLink to="/suppliers" class="btn-primary">{{ $t('saved.browseSuppliers') }}</NuxtLink>
      </EmptyState>
      <ul v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="s in saved.items.value" :key="s.slug" class="glass-panel flex flex-col gap-3 rounded-2xl p-5">
          <div class="flex items-start gap-3">
            <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-950 text-sm font-bold text-accent-ink">{{ s.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() }}</span>
            <div class="min-w-0 flex-1">
              <NuxtLink :to="`/suppliers/${s.slug}`" class="flex items-center gap-1.5 font-semibold text-slate-950 hover:underline">
                <span class="truncate">{{ s.name }}</span><BadgeCheck v-if="s.verified" class="size-4 shrink-0 text-brand-600" />
              </NuxtLink>
              <p v-if="s.area" class="flex items-center gap-1 text-xs text-slate-500"><MapPin class="size-3.5" />{{ $t(`area.${s.area}`) }}</p>
            </div>
            <SaveSupplierButton :slug="s.slug" compact />
          </div>
          <p class="flex items-center gap-4 text-sm text-slate-600">
            <span><b class="text-slate-950">{{ s.listing_count }}</b> {{ $t('home.suppliers.products') }}</span>
            <span v-if="s.rating" class="inline-flex items-center gap-1"><Star class="size-3.5 fill-amber-400 text-amber-400" />{{ s.rating.toFixed(1) }} ({{ s.rating_count }})</span>
          </p>
          <button
            type="button"
            class="inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition"
            :class="s.preferred ? 'border-accent bg-accent/10 text-accent' : 'border-slate-200 text-slate-600 hover:border-slate-300'"
            :aria-pressed="s.preferred"
            :aria-label="$t('procure.preferred.toggle', { name: s.name })"
            :disabled="preferBusy === s.slug"
            @click="prefer(s.slug, !s.preferred)"
          >
            <ThumbsUp class="size-3.5" :class="s.preferred && 'fill-current'" aria-hidden="true" />{{ s.preferred ? $t('procure.preferred.on') : $t('procure.preferred.off') }}
          </button>
          <div class="mt-auto flex gap-2">
            <NuxtLink :to="{ path: '/products', query: { supplier: s.slug } }" class="btn-primary flex-1 text-sm">{{ $t('saved.shopSupplier') }}</NuxtLink>
            <NuxtLink :to="`/suppliers/${s.slug}`" class="btn-ghost text-sm">{{ $t('home.suppliers.viewProfile') }}</NuxtLink>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
