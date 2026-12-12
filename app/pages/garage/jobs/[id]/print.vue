<script setup lang="ts">
import { Printer } from 'lucide-vue-next'
import type { JobCardDetail } from '~/types/api'

/*
 * The job card on paper (roadmap B2): for the car's dashboard or the workshop wall. The work and
 * parts with space for ticks and notes, the time spent, and signature lines. No prices.
 */
definePageMeta({ layout: false, middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const route = useRoute()
const auth = useAuthStore()
const id = route.params.id as string

const { data: card, error } = await useAsyncData(`job-print-${id}`, async () => (await api<JobCardDetail>(`/job-cards/${id}`)).data)
useSeoMeta({ title: () => card.value ? t('job.printTitle', { number: card.value.number }) : t('job.detailTitle'), robots: 'noindex' })
useHead({ htmlAttrs: { lang: locale, dir: () => (locale.value.startsWith('ar') ? 'rtl' : 'ltr') } })

const labour = computed(() => card.value?.items.filter((i) => i.kind === 'labour') ?? [])
const parts = computed(() => card.value?.items.filter((i) => i.kind === 'part') ?? [])
const qty = (v: string | null) => (v === null ? '' : String(Number(v)))
const printedOn = formatDate(new Date().toISOString(), locale.value)
const print = () => window.print()
</script>

<template>
  <main class="mx-auto max-w-3xl bg-white p-8 text-slate-900 print:max-w-none print:p-0">
    <p v-if="error || !card">{{ $t('job.notFound') }}</p>
    <template v-else>
      <div class="mb-6 flex justify-end print:hidden">
        <button type="button" class="btn-primary" @click="print"><Printer class="size-4" aria-hidden="true" />{{ $t('job.print') }}</button>
      </div>

      <header class="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-4">
        <div>
          <p class="text-sm text-slate-600">{{ auth.company?.name }}</p>
          <h1 class="text-2xl font-bold" dir="ltr">{{ $t('job.printTitle', { number: card.number }) }}</h1>
          <p v-if="card.estimate" class="text-sm text-slate-600">{{ $t('job.fromEstimate', { number: card.estimate.number }) }}</p>
        </div>
        <dl class="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-sm">
          <dt class="text-slate-500">{{ $t('job.statusLabel') }}</dt><dd class="font-medium">{{ $t(`job.status.${card.status}`) }}</dd>
          <dt class="text-slate-500">{{ $t('job.mechanic') }}</dt><dd class="font-medium">{{ card.mechanic?.name ?? '________________' }}</dd>
          <dt class="text-slate-500">{{ $t('job.bay') }}</dt><dd class="font-medium">{{ card.bay ?? '______' }}</dd>
        </dl>
      </header>

      <section class="mt-4 grid grid-cols-2 gap-4 text-sm">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">{{ $t('job.col.car') }}</p>
          <p class="font-medium">{{ card.vehicle_label || '—' }}</p>
          <p><span v-if="card.plate" dir="ltr">{{ card.plate }}</span><span v-if="card.odometer_km"> · {{ $t('job.odometer', { km: card.odometer_km.toLocaleString(locale) }) }}</span></p>
        </div>
        <div>
          <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">{{ $t('job.customer') }}</p>
          <p class="font-medium">{{ card.customer_name }}</p>
          <p v-if="card.customer_phone" dir="ltr">{{ card.customer_phone }}</p>
        </div>
      </section>

      <section v-if="labour.length" class="mt-6">
        <h2 class="border-b border-slate-300 pb-1 font-semibold">{{ $t('job.work.title') }}</h2>
        <ul class="mt-2 space-y-1.5 text-sm">
          <li v-for="w in labour" :key="w.id" class="flex items-center gap-3">
            <span class="inline-flex size-4 shrink-0 items-center justify-center border border-slate-500 text-xs" aria-hidden="true">{{ w.done ? '✓' : '' }}</span>
            <span class="flex-1">{{ w.name }}</span>
            <span class="tabular-nums text-slate-600">{{ $t('job.work.hours', { n: qty(w.quantity) }) }}</span>
          </li>
        </ul>
      </section>

      <section class="mt-6">
        <h2 class="border-b border-slate-300 pb-1 font-semibold">{{ $t('job.parts.title') }}</h2>
        <table class="mt-2 w-full text-sm">
          <thead>
            <tr class="text-xs uppercase tracking-wide text-slate-500">
              <th class="py-1 text-start font-medium">{{ $t('job.parts.name') }}</th>
              <th class="py-1 text-start font-medium">{{ $t('job.parts.oem') }}</th>
              <th class="w-20 py-1 text-end font-medium">{{ $t('job.parts.planned') }}</th>
              <th class="w-20 py-1 text-end font-medium">{{ $t('job.parts.used') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in parts" :key="p.id" class="border-b border-slate-200">
              <td class="py-1.5">{{ p.name }}</td>
              <td class="py-1.5 font-mono text-xs" dir="ltr">{{ p.oem_number ?? '' }}</td>
              <td class="py-1.5 text-end tabular-nums">{{ qty(p.quantity) }}</td>
              <td class="py-1.5 text-end tabular-nums">{{ qty(p.used_quantity) || '____' }}</td>
            </tr>
            <tr v-for="n in 2" :key="`blank-${n}`" class="border-b border-slate-200"><td class="py-3" colspan="4" /></tr>
          </tbody>
        </table>
      </section>

      <section class="mt-6 text-sm">
        <h2 class="border-b border-slate-300 pb-1 font-semibold">{{ $t('job.time.title') }}</h2>
        <p class="mt-2">
          {{ $t('job.time.logged', { logged: formatMinutes(card.logged_minutes, locale) }) }}
          <template v-if="card.planned_minutes"> · {{ $t('job.time.planned', { planned: formatMinutes(card.planned_minutes, locale) }) }}</template>
        </p>
      </section>

      <section v-if="card.notes" class="mt-6 text-sm">
        <h2 class="border-b border-slate-300 pb-1 font-semibold">{{ $t('job.notes') }}</h2>
        <p class="mt-2 whitespace-pre-line">{{ card.notes }}</p>
      </section>

      <section class="mt-12 grid grid-cols-3 gap-8 text-sm">
        <div v-for="label in [$t('job.signMechanic'), $t('job.signCheck'), $t('job.signCustomer')]" :key="label" class="border-t border-slate-500 pt-1 text-slate-600">{{ label }}</div>
      </section>
      <p class="mt-8 text-xs text-slate-400">{{ $t('job.printedOn', { date: printedOn }) }}</p>
    </template>
  </main>
</template>
