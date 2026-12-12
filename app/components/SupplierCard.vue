<script setup lang="ts">
import { BadgeCheck, CalendarCheck, MapPin, Package, Star } from 'lucide-vue-next'
import type { SupplierSummary } from '~/types/api'

/** Supplier in the showcase and directory: initials logo, location, rating, years trading on the platform, top categories. */
const props = defineProps<{ supplier: SupplierSummary }>()
const { locale } = useI18n()

const initials = computed(() => props.supplier.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase())
const since = computed(() => props.supplier.member_since
  ? new Date(props.supplier.member_since).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE', { year: 'numeric', month: 'short' })
  : '')
</script>

<template>
  <article class="group flex flex-col rounded-2xl border border-slate-200/70 bg-white p-5 transition duration-300 hover:border-slate-300 hover:shadow-[0_24px_48px_-28px_rgb(11_22_40/0.35)]">
    <div class="flex items-start gap-3.5">
      <span class="grid size-12 shrink-0 place-items-center rounded-full bg-[#f4f5f7] text-sm font-semibold tracking-wide text-ink ring-1 ring-slate-200">
        {{ initials }}
      </span>
      <div class="min-w-0 flex-1">
        <h3 class="truncate font-medium text-ink">{{ supplier.name }}</h3>
        <p class="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
          <MapPin class="size-3" aria-hidden="true" />
          <template v-if="supplier.area">{{ $t(`area.${supplier.area}`) }}, </template>{{ supplier.emirate ? $t(`emirates.${supplier.emirate}`) : $t('home.card.uae') }}
        </p>
        <div class="mt-2 flex flex-wrap items-center gap-1.5">
          <span class="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
            <BadgeCheck class="size-3.5 text-brand-600" aria-hidden="true" />{{ $t('market.verified') }}
          </span>
          <span class="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500 ring-1 ring-slate-200/70">{{ $t(`businessType.${supplier.business_type}`) }}</span>
        </div>
      </div>
    </div>

    <dl class="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-[#f6f7f9] py-2.5 text-center rtl:divide-x-reverse">
      <div>
        <dt class="sr-only">{{ $t('home.suppliers.products') }}</dt>
        <dd class="inline-flex items-center gap-1 text-sm font-semibold text-ink"><Package class="size-3.5 text-slate-400" aria-hidden="true" />{{ supplier.listing_count }}</dd>
        <p class="text-[11px] text-slate-500" aria-hidden="true">{{ $t('home.suppliers.products') }}</p>
      </div>
      <div>
        <dt class="sr-only">{{ $t('home.suppliers.rating') }}</dt>
        <dd class="inline-flex items-center gap-1 text-sm font-semibold text-ink">
          <Star class="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />{{ supplier.rating_count ? Number(supplier.rating).toFixed(1) : '–' }}
        </dd>
        <p class="text-[11px] text-slate-500" aria-hidden="true">{{ $t('home.suppliers.reviews', { n: supplier.rating_count }, supplier.rating_count) }}</p>
      </div>
      <div>
        <dt class="sr-only">{{ $t('home.suppliers.since') }}</dt>
        <dd class="inline-flex items-center gap-1 text-sm font-semibold text-ink"><CalendarCheck class="size-3.5 text-slate-400" aria-hidden="true" />{{ since }}</dd>
        <p class="text-[11px] text-slate-500" aria-hidden="true">{{ $t('home.suppliers.since') }}</p>
      </div>
    </dl>

    <div v-if="supplier.categories.length" class="mt-4 flex flex-wrap gap-1.5">
      <span v-for="c in supplier.categories" :key="c.slug" class="rounded-full bg-[#f6f7f9] px-2.5 py-0.5 text-xs text-slate-500">{{ c.name }}</span>
    </div>

    <div class="mt-auto grid grid-cols-2 gap-2 pt-5">
      <NuxtLink :to="`/suppliers/${supplier.slug}`" class="flex h-9 items-center justify-center rounded-full bg-ink text-sm font-medium text-white transition hover:bg-ink-2">
        {{ $t('home.suppliers.viewProfile') }}
      </NuxtLink>
      <NuxtLink :to="{ path: '/garage/rfqs/new' }" class="flex h-9 items-center justify-center rounded-full text-sm font-medium text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-ink">
        {{ $t('home.suppliers.requestQuote') }}
      </NuxtLink>
    </div>
  </article>
</template>
