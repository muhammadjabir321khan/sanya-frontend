<script setup lang="ts">
import { CheckCircle2, TriangleAlert } from 'lucide-vue-next'
import type { BuyAgainResult } from '~/types/api'

/** What a "buy again" or "add list to cart" did: added lines, and why others were not added. */
defineProps<{ result: BuyAgainResult }>()
</script>

<template>
  <div class="space-y-2 rounded-xl border p-3 text-sm" :class="result.added.length ? 'border-success/30 bg-success-soft' : 'border-amber-200 bg-amber-50'" role="status">
    <p v-if="result.added.length" class="flex flex-wrap items-center gap-2 font-medium text-success">
      <CheckCircle2 class="size-4" /> {{ $t('saved.addedToCart', { n: result.added.length }, result.added.length) }}
      <NuxtLink to="/cart" class="btn-primary ms-auto px-3 py-1.5 text-xs">{{ $t('saved.goToCart') }}</NuxtLink>
    </p>
    <ul v-if="result.skipped.length" class="space-y-1 text-amber-900">
      <li v-for="(s, i) in result.skipped" :key="i" class="flex gap-2">
        <TriangleAlert class="mt-0.5 size-4 shrink-0" />
        <span><b>{{ s.title }}</b> — {{ s.reason === 'partial' ? $t('saved.skipped.partial', { n: s.available ?? 0 }) : s.reason === 'cart' ? s.message : $t('saved.skipped.unavailable') }}</span>
      </li>
    </ul>
  </div>
</template>
