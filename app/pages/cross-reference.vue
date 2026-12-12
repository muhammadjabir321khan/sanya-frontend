<script setup lang="ts">
import { ArrowRightLeft, BadgeCheck, Info, PackageSearch, Search, Tags, TrendingDown } from 'lucide-vue-next'
import type { CrossReference, CrossReferencePart } from '~/types/api'

// Public part-number cross-reference: one number in, every equivalent part and offer out.
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const api = useApi()

const number = computed(() => String(route.query.number ?? '').trim())
const text = ref(number.value)
watch(number, (n) => (text.value = n))

useSeoMeta({
  title: () => (number.value ? t('xref.resultsFor', { number: number.value }) : t('xref.title')),
  description: () => t('xref.sub'),
})

const { data, pending, error } = await useAsyncData(
  'cross-reference',
  async () => (number.value ? (await api<CrossReference>('/marketplace/cross-reference', { company: false, query: { number: number.value } })).data : null),
  { watch: [number] },
)

function submit() {
  const n = text.value.trim()
  if (n) router.push({ query: { number: n } })
}

const money = (v: string | number | null) => (v === null ? '' : formatMoney(v, locale.value))
const relationClass: Record<CrossReferencePart['relation'], string> = {
  oem: 'bg-brand-600 text-white',
  alternative: 'bg-ink text-white',
  supersession: 'bg-amber-100 text-amber-900',
  equivalent: 'bg-slate-100 text-slate-700',
}
const examples = ['04465-33480', 'P83165', '90915-YZZE1']

// Every offer in one list, cheapest first, with the part it belongs to.
const offers = computed(() => {
  if (!data.value) return []
  const rows = [
    ...data.value.parts.flatMap((p) => p.offers.map((o) => ({ offer: o, part: p as CrossReferencePart | null }))),
    ...data.value.other_offers.map((o) => ({ offer: o, part: null as CrossReferencePart | null })),
  ]
  return rows.sort((a, b) => Number(a.offer.price) - Number(b.offer.price))
})
const rfqLink = computed(() => ({ path: '/garage/rfqs/new', query: { oem: number.value } }))
</script>

<template>
  <div class="bg-[#f6f7f9]">
    <PublicHero :title="$t('xref.title')" :sub="$t('xref.sub')" :eyebrow="$t('xref.eyebrow')">
      <form class="flex max-w-3xl flex-wrap gap-2" role="search" @submit.prevent="submit">
        <div class="relative min-w-60 flex-1">
          <Search class="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-white/45" aria-hidden="true" />
          <input v-model="text" type="search" dir="ltr" class="input h-12 rounded-xl ps-12 font-mono text-[15px]" :placeholder="$t('xref.placeholder')" :aria-label="$t('xref.label')">
        </div>
        <button class="btn-primary h-12 rounded-xl px-6">
          <ArrowRightLeft class="size-4" /> {{ $t('xref.search') }}
        </button>
      </form>
      <p class="mt-3 flex flex-wrap items-center gap-2 text-sm text-white/60">
        {{ $t('xref.examples') }}:
        <NuxtLink v-for="e in examples" :key="e" :to="{ query: { number: e } }" class="rounded-lg border border-white/15 px-2 py-0.5 font-mono text-white/80 hover:border-white/40 hover:text-white" dir="ltr">{{ e }}</NuxtLink>
      </p>
    </PublicHero>

    <div class="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <!-- Before a search: what this does -->
      <section v-if="!number" class="grid gap-4 md:grid-cols-3">
        <div v-for="(item, i) in [
          { icon: BadgeCheck, title: $t('xref.intro.one'), text: $t('xref.intro.oneText') },
          { icon: Tags, title: $t('xref.intro.two'), text: $t('xref.intro.twoText') },
          { icon: TrendingDown, title: $t('xref.intro.three'), text: $t('xref.intro.threeText') },
        ]" :key="i" class="pub-card flex gap-4">
          <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><component :is="item.icon" class="size-5" /></span>
          <span>
            <span class="block font-semibold text-ink">{{ item.title }}</span>
            <span class="mt-1 block text-sm text-slate-600">{{ item.text }}</span>
          </span>
        </div>
      </section>

      <template v-else>
        <div v-if="pending && !data" class="space-y-4">
          <div v-for="i in 3" :key="i" class="h-40 animate-pulse rounded-2xl bg-white" />
        </div>

        <p v-else-if="error" class="pub-card text-sm text-danger" role="alert">{{ error.message }}</p>

        <template v-else-if="data">
          <!-- Summary -->
          <section class="pub-card flex flex-wrap items-center gap-x-8 gap-y-3">
            <h2 class="me-auto text-lg font-semibold text-ink">
              <i18n-t keypath="xref.resultsFor" scope="global">
                <template #number><span class="font-mono" dir="ltr">{{ data.number }}</span></template>
              </i18n-t>
            </h2>
            <dl class="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <div><dt class="sr-only">{{ $t('xref.summary.parts', 2) }}</dt><dd><b class="text-ink">{{ data.summary.parts }}</b> {{ $t('xref.summary.parts', data.summary.parts) }}</dd></div>
              <div><dt class="sr-only">{{ $t('xref.summary.brands', 2) }}</dt><dd><b class="text-ink">{{ data.summary.brands }}</b> {{ $t('xref.summary.brands', data.summary.brands) }}</dd></div>
              <div><dt class="sr-only">{{ $t('xref.summary.offers', 2) }}</dt><dd><b class="text-ink">{{ data.summary.offers }}</b> {{ $t('xref.summary.offers', data.summary.offers) }}</dd></div>
              <div><dt class="sr-only">{{ $t('xref.summary.suppliers', 2) }}</dt><dd><b class="text-ink">{{ data.summary.suppliers }}</b> {{ $t('xref.summary.suppliers', data.summary.suppliers) }}</dd></div>
            </dl>
            <p v-if="data.summary.from_price" class="rounded-xl bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700">{{ $t('xref.summary.from', { price: money(data.summary.from_price) }) }}</p>
          </section>

          <!-- Nothing at all -->
          <section v-if="!data.parts.length && !data.other_offers.length" class="pub-card">
            <EmptyState :icon="PackageSearch" :title="$t('xref.empty', { number: data.number })" :description="$t('xref.emptySub')">
              <NuxtLink :to="rfqLink" class="btn-primary">{{ $t('xref.askSuppliers') }}</NuxtLink>
            </EmptyState>
          </section>

          <!-- Every offer, cheapest first -->
          <section v-if="offers.length" class="pub-card overflow-hidden p-0">
            <h3 class="border-b border-slate-100 px-5 py-4 text-lg font-semibold text-ink">{{ $t('xref.compareTitle') }}</h3>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[720px] text-sm">
                <thead class="bg-slate-50 text-start text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th class="px-5 py-2.5 text-start font-semibold">{{ $t('xref.col.part') }}</th>
                    <th class="px-3 py-2.5 text-start font-semibold">{{ $t('inventory.condition') }}</th>
                    <th class="px-3 py-2.5 text-start font-semibold">{{ $t('order.supplier') }}</th>
                    <th class="px-3 py-2.5 text-end font-semibold">{{ $t('xref.col.price') }}</th>
                    <th class="px-5 py-2.5"><span class="sr-only">{{ $t('xref.col.view') }}</span></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="({ offer: o, part }, i) in offers" :key="o.id" class="transition hover:bg-slate-50/70">
                    <td class="px-5 py-3">
                      <p class="flex flex-wrap items-center gap-1.5">
                        <span v-if="part" class="rounded-full px-2 py-0.5 text-[11px] font-semibold" :class="relationClass[part.relation]">{{ $t(`xref.relation.${part.relation}`) }}</span>
                        <span v-if="o.brand" class="text-xs font-semibold uppercase text-slate-500">{{ o.brand.name }}</span>
                        <span v-if="i === 0 && offers.length > 1" class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{{ $t('xref.lowest') }}</span>
                      </p>
                      <NuxtLink :to="`/products/${o.id}`" class="mt-0.5 block font-medium text-ink hover:text-brand-700">{{ o.title }}</NuxtLink>
                      <p v-if="o.oem_number" class="font-mono text-xs text-slate-500" dir="ltr">{{ o.oem_number }}</p>
                    </td>
                    <td class="px-3 py-3"><span class="rounded-md px-2 py-0.5 text-xs font-medium" :class="conditionClass(o.condition)">{{ $t(`condition.${o.condition}`) }}</span></td>
                    <td class="px-3 py-3">
                      <span class="flex items-center gap-1 font-medium text-slate-800">{{ o.supplier.name }}<BadgeCheck v-if="o.supplier.verified" class="size-3.5 text-brand-600" /></span>
                      <span v-if="o.supplier.area" class="text-xs text-slate-500">{{ $t(`area.${o.supplier.area}`) }}</span>
                    </td>
                    <td class="px-3 py-3 text-end">
                      <span class="text-base font-bold text-brand-600">{{ money(o.price) }}</span>
                      <span class="block text-xs text-slate-500">{{ $t('home.card.inclVat') }}</span>
                    </td>
                    <td class="px-5 py-3 text-end">
                      <NuxtLink :to="`/products/${o.id}`" class="btn-secondary whitespace-nowrap px-3 py-1.5 text-xs">{{ $t('xref.col.view') }}</NuxtLink>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <!-- The parts behind the offers, with their numbers -->
          <section v-if="data.parts.length" class="space-y-3">
            <h3 class="text-lg font-semibold text-ink">{{ $t('xref.partsTitle') }}</h3>
            <div class="grid gap-4 lg:grid-cols-2">
              <article v-for="p in data.parts" :key="p.id" class="pub-card flex flex-col gap-3">
                <p class="flex flex-wrap items-center gap-2">
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-semibold" :class="relationClass[p.relation]">{{ $t(`xref.relation.${p.relation}`) }}</span>
                  <span v-if="p.brand" class="text-xs font-semibold uppercase tracking-wide text-slate-500">{{ p.brand.name }}</span>
                  <span v-if="p.brand?.genuine" class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"><BadgeCheck class="size-3.5" />{{ $t('xref.genuine') }}</span>
                  <span v-if="p.category" class="text-xs text-slate-400">· {{ p.category.name }}</span>
                </p>
                <div>
                  <h4 class="font-semibold text-ink">{{ p.name }}</h4>
                  <p class="mt-0.5 text-xs text-slate-500">{{ $t(`xref.relationHint.${p.relation}`) }}</p>
                </div>
                <ul class="flex flex-wrap gap-1.5" :aria-label="$t('xref.numbers')">
                  <li
                    v-for="n in p.numbers"
                    :key="n.number"
                    class="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs"
                    :class="n.searched ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-700'"
                  >
                    <span class="text-[10px] font-semibold uppercase text-slate-400">{{ $t(`xref.numberType.${n.type}`) }}</span>
                    <NuxtLink :to="{ query: { number: n.number } }" class="font-mono font-medium hover:underline" dir="ltr">{{ n.number }}</NuxtLink>
                  </li>
                </ul>
                <p class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
                  <template v-if="p.offer_count">
                    <span class="text-slate-600">{{ p.offer_count }} {{ $t('xref.summary.offers', p.offer_count) }}</span>
                    <span class="font-bold text-brand-600">{{ $t('xref.summary.from', { price: money(p.from_price) }) }}</span>
                  </template>
                  <template v-else>
                    <span class="text-slate-500">{{ $t('xref.noOffers') }}</span>
                    <NuxtLink :to="{ path: '/garage/rfqs/new', query: { oem: p.numbers[0]?.number, name: p.name } }" class="font-semibold text-brand-700 hover:text-brand-600">{{ $t('xref.askSuppliers') }} →</NuxtLink>
                  </template>
                </p>
              </article>
            </div>
          </section>

          <p class="flex items-start gap-2 text-xs text-slate-500">
            <Info class="mt-0.5 size-4 shrink-0" /> {{ $t('xref.disclaimer') }}
          </p>
        </template>
      </template>
    </div>
  </div>
</template>
