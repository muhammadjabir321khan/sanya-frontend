<script setup lang="ts">
import type { Listing } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t } = useI18n()
useSeoMeta({ title: () => t('inventory.add'), robots: 'noindex' })

// After creating, continue on the edit page to add photos.
const onSaved = (l: Listing) => navigateTo({ path: `/supplier/inventory/${l.id}`, query: { created: '1' } })
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-4">
    <NuxtLink to="/supplier/inventory" class="text-sm text-brand-600 hover:underline">‹ {{ $t('nav.inventory') }}</NuxtLink>
    <h1 class="text-2xl font-semibold">{{ $t('inventory.add') }}</h1>
    <ListingForm @saved="onSaved" />
  </div>
</template>
