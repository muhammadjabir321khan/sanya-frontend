<script setup lang="ts">
import type { Part, Rfq } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('rfq.new'), robots: 'noindex' })
const api = useApi()
const route = useRoute()
const auth = useAuthStore()

// Prefill from "Request a quote" buttons: ?part=<uuid>, ?vehicle=<uuid>, ?name=&oem=&category=<id>
const partId = typeof route.query.part === 'string' ? route.query.part : ''
const { data: part } = await useAsyncData(`rfq-prefill-${partId}`, async () => (partId ? (await api<Part>(`/parts/${partId}`, { company: false })).data : null))
const prefill = {
  part: part.value,
  vehicleId: typeof route.query.vehicle === 'string' ? route.query.vehicle : undefined,
  name: typeof route.query.name === 'string' ? route.query.name : undefined,
  oem: typeof route.query.oem === 'string' ? route.query.oem : undefined,
  categoryId: Number(route.query.category) || undefined,
}

function saved(rfq: Rfq) {
  navigateTo(`/garage/rfqs/${rfq.id}`)
}
</script>

<template>
  <div class="max-w-3xl space-y-5">
    <div>
      <NuxtLink to="/garage/rfqs" class="text-sm text-brand-700 hover:underline">‹ {{ $t('nav.rfqs') }}</NuxtLink>
      <h1 class="mt-1 text-2xl font-semibold">{{ $t('rfq.new') }}</h1>
      <p class="text-sm text-slate-600">{{ $t('rfq.newIntro') }}</p>
    </div>
    <p v-if="!auth.can('rfqs.create')" class="card text-sm text-slate-600">{{ $t('rfq.noPermission') }}</p>
    <RfqForm v-else :prefill="prefill" @saved="saved" />
  </div>
</template>
