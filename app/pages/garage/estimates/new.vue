<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'
import type { CustomerDetail, RepairEstimate } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('estimate.new'), robots: 'noindex' })

// "New estimate for this customer" (roadmap A7) opens the form with the customer filled in.
const route = useRoute()
const api = useApi()
const customerId = typeof route.query.customer === 'string' ? route.query.customer : ''
const { data: customer } = await useAsyncData(`estimate-customer-${customerId}`, async () => (customerId ? (await api<CustomerDetail>(`/customers/${customerId}`).catch(() => null))?.data ?? null : null))
const onSaved = (e: RepairEstimate) => navigateTo(`/garage/estimates/${e.id}`)
</script>

<template>
  <div class="space-y-5">
    <NuxtLink to="/garage/estimates" class="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft class="size-4 rtl:-scale-x-100" />{{ $t('nav.estimates') }}</NuxtLink>
    <PageHeader :title="$t('estimate.new')" :description="$t('estimate.newIntro')" />
    <EstimateForm :customer="customer" @saved="onSaved" />
  </div>
</template>
