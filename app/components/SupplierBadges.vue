<script setup lang="ts">
/** Earned scorecard badges (roadmap A3), as small chips. */
import { Award, ShieldCheck, Star, Zap } from 'lucide-vue-next'
import type { SupplierBadge } from '~/types/api'

defineProps<{ badges: SupplierBadge[]; dark?: boolean }>()
const icons = { fast_responder: Zap, reliable: ShieldCheck, few_disputes: Award, top_rated: Star } as const
</script>

<template>
  <ul v-if="badges.length" class="flex flex-wrap gap-1.5" :aria-label="$t('score.badgesLabel')">
    <li
      v-for="b in badges"
      :key="b"
      class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
      :class="dark ? 'border border-white/15 bg-white/10 text-white' : 'bg-emerald-50 text-emerald-800'"
      :title="$t(`score.badge.${b}.hint`)"
    >
      <component :is="icons[b]" class="size-3.5" aria-hidden="true" />{{ $t(`score.badge.${b}.name`) }}
    </li>
  </ul>
</template>
