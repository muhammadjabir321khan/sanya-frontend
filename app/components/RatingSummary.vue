<script setup lang="ts">
import type { RatingKey, ReviewSummary } from '~/types/api'

/** Average, per-category averages and the 5→1 distribution of a supplier's reviews. */
defineProps<{ summary: ReviewSummary }>()
const keys: RatingKey[] = ['accuracy', 'condition', 'communication', 'delivery']
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-3">
    <div class="text-center">
      <p class="text-4xl font-semibold" dir="ltr">{{ summary.average !== null ? summary.average.toFixed(1) : '—' }}</p>
      <StarRating :value="summary.average" size="md" />
      <p class="text-sm text-slate-500">{{ $t('review.count', summary.count) }}</p>
    </div>
    <ul class="space-y-1 text-sm">
      <li v-for="n in [5, 4, 3, 2, 1]" :key="n" class="flex items-center gap-2" dir="ltr">
        <span class="w-6 text-slate-600">{{ n }}★</span>
        <span class="h-2 flex-1 overflow-hidden rounded bg-slate-100">
          <span class="block h-full bg-warning-soft" :style="{ width: summary.count ? `${(100 * (summary.distribution[String(n) as '1'] ?? 0)) / summary.count}%` : '0%' }" />
        </span>
        <span class="w-8 text-end text-slate-500">{{ summary.distribution[String(n) as '1'] ?? 0 }}</span>
      </li>
    </ul>
    <ul class="space-y-1 text-sm">
      <li v-for="k in keys" :key="k" class="flex items-center justify-between gap-2">
        <span class="text-slate-600">{{ $t(`review.k.${k}`) }}</span>
        <span dir="ltr">{{ summary.categories[k] !== null ? summary.categories[k]!.toFixed(1) : '—' }}</span>
      </li>
    </ul>
  </div>
</template>
