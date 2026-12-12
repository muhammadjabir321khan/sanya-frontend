<script setup lang="ts">
import { BadgeCheck, ClipboardList, FileCheck2, HandCoins, Mail, MessagesSquare, PackageCheck, Scale, ScanSearch, Store, Truck, UserPlus } from 'lucide-vue-next'

// Buyer and supplier guide, buyer protection and FAQ. Describes only what the platform does today.
const { t, tm, rt } = useI18n()
useSeoMeta({ title: () => t('guide.title'), description: () => t('guide.sub') })

const buyerSteps = [
  { icon: ClipboardList, key: 'b1' }, { icon: MessagesSquare, key: 'b2' }, { icon: HandCoins, key: 'b3' }, { icon: Truck, key: 'b4' },
]
const supplierSteps = [
  { icon: UserPlus, key: 's1' }, { icon: FileCheck2, key: 's2' }, { icon: Store, key: 's3' }, { icon: PackageCheck, key: 's4' },
]
const protection = [
  { icon: BadgeCheck, key: 'p1' }, { icon: ScanSearch, key: 'p2' }, { icon: Scale, key: 'p3' },
]
const faq = computed(() => (tm('guide.faq') as { q: string; a: string }[]).map((f) => ({ q: rt(f.q), a: rt(f.a) })))
const contactEmail = 'privacy@saniyaparts.ae'
</script>

<template>
  <div class="bg-[#f6f7f9]">
    <PublicHero :title="$t('guide.title')" :sub="$t('guide.sub')" :eyebrow="$t('home.nav.services')">
      <nav class="flex flex-wrap gap-2 text-sm" :aria-label="$t('guide.title')">
        <a v-for="s in ['buyers', 'suppliers', 'protection', 'faq', 'contact']" :key="s" :href="`#${s}`" class="rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-white/80 transition hover:border-white/30 hover:text-white">{{ $t(`guide.nav.${s}`) }}</a>
      </nav>
    </PublicHero>

    <div class="mx-auto max-w-[1100px] space-y-14 px-4 py-12 sm:px-6">
      <section v-for="block in [{ id: 'buyers', steps: buyerSteps }, { id: 'suppliers', steps: supplierSteps }]" :id="block.id" :key="block.id" class="scroll-mt-40">
        <HomeSectionHead :title="$t(`guide.${block.id}.title`)" :sub="$t(`guide.${block.id}.sub`)" />
        <ol class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li v-for="(s, i) in block.steps" :key="s.key" class="relative rounded-2xl border border-slate-200/80 bg-white p-5">
            <span class="absolute end-4 top-3 text-4xl font-extrabold text-slate-100" aria-hidden="true">{{ i + 1 }}</span>
            <span class="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-600"><component :is="s.icon" class="size-5" aria-hidden="true" /></span>
            <p class="mt-4 font-bold text-ink">{{ $t(`guide.steps.${s.key}.title`) }}</p>
            <p class="mt-1 text-sm text-slate-600">{{ $t(`guide.steps.${s.key}.text`) }}</p>
          </li>
        </ol>
        <NuxtLink :to="block.id === 'buyers' ? '/garage/rfqs/new' : '/register'" class="mt-5 inline-flex h-11 items-center rounded-full bg-brand-600 px-6 text-sm font-bold text-white transition hover:bg-brand-700">
          {{ $t(`guide.${block.id}.cta`) }}
        </NuxtLink>
      </section>

      <section id="protection" class="scroll-mt-40">
        <HomeSectionHead :title="$t('guide.protection.title')" :sub="$t('guide.protection.sub')" />
        <ul class="mt-6 grid gap-4 md:grid-cols-3">
          <li v-for="p in protection" :key="p.key" class="rounded-2xl border border-slate-200/80 bg-white p-5">
            <span class="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-[#ff8a3d] to-brand-600 text-white"><component :is="p.icon" class="size-5" aria-hidden="true" /></span>
            <p class="mt-4 font-bold text-ink">{{ $t(`guide.protection.${p.key}.title`) }}</p>
            <p class="mt-1 text-sm text-slate-600">{{ $t(`guide.protection.${p.key}.text`) }}</p>
          </li>
        </ul>
        <p class="mt-4 text-sm text-slate-500">{{ $t('guide.protection.note') }} <NuxtLink to="/legal/terms" class="font-medium text-brand-700 hover:underline">{{ $t('legal.terms') }}</NuxtLink></p>
      </section>

      <section id="faq" class="scroll-mt-40">
        <HomeSectionHead :title="$t('guide.nav.faq')" />
        <div class="mt-6 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <details v-for="f in faq" :key="f.q" class="group px-5 py-4">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
              {{ f.q }}<span class="text-xl leading-none text-brand-600 transition group-open:rotate-45" aria-hidden="true">+</span>
            </summary>
            <p class="mt-2 text-sm text-slate-600">{{ f.a }}</p>
          </details>
        </div>
      </section>

      <section id="contact" class="scroll-mt-40">
        <div class="flex flex-col gap-5 rounded-3xl bg-gradient-to-br from-ink to-[#25365a] p-8 text-white md:flex-row md:items-center">
          <span class="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/10 text-[#fdba74]"><Mail class="size-6" aria-hidden="true" /></span>
          <div class="flex-1">
            <h2 class="text-2xl font-extrabold">{{ $t('guide.contact.title') }}</h2>
            <p class="mt-1 text-white/70">{{ $t('guide.contact.text') }}</p>
          </div>
          <a :href="`mailto:${contactEmail}`" class="inline-flex h-11 items-center rounded-full bg-white px-6 text-sm font-bold text-ink" dir="ltr">{{ contactEmail }}</a>
        </div>
      </section>
    </div>
  </div>
</template>
