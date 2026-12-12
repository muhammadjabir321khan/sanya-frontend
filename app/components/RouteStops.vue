<script setup lang="ts">
import { MapPin, Navigation, Package, Phone } from 'lucide-vue-next'

/** A suggested route (roadmap B11): stops in order, with the time from the start and a Google Maps link. */
import type { RoutePlan } from '~/types/routes'

defineProps<{ plan: RoutePlan }>()
</script>

<template>
  <div class="space-y-3">
    <p v-if="!plan.stops.length" class="text-sm text-slate-500">{{ $t('routes.noStops') }}</p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-3 text-sm">
        <span class="font-medium">{{ $t('routes.total', { minutes: plan.total_minutes, km: plan.total_km }) }}</span>
        <span v-if="plan.start" class="text-slate-500">{{ plan.start.label === 'here' ? $t('routes.fromHere') : $t('routes.fromPlace', { place: plan.start.label }) }}</span>
        <span v-if="plan.estimated" class="text-xs text-warning">{{ $t('routes.estimated') }}</span>
        <a v-if="plan.navigation_url" :href="plan.navigation_url" target="_blank" rel="noopener" class="btn-primary ms-auto"><Navigation class="size-4" aria-hidden="true" />{{ $t('routes.navigate') }}</a>
      </div>
      <ol class="space-y-2" :aria-label="$t('routes.stops')">
        <li v-for="s in plan.stops" :key="`${s.kind}-${s.delivery_id}`" class="flex gap-3 rounded-xl border border-slate-200 p-3 text-sm" :data-testid="`stop-${s.seq}`">
          <span class="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold" :class="s.kind === 'pickup' ? 'bg-info-soft text-info' : 'bg-success-soft text-success'">{{ s.seq }}</span>
          <div class="min-w-0 flex-1 space-y-0.5">
            <p class="flex flex-wrap items-center gap-2 font-medium">
              <component :is="s.kind === 'pickup' ? Package : MapPin" class="size-4 text-slate-500" aria-hidden="true" />
              {{ s.kind === 'pickup' ? $t('routes.pickupFrom', { name: s.name }) : $t('routes.dropAt', { name: s.name }) }}
              <NuxtLink :to="`/delivery/${s.delivery_id}`" class="font-mono text-xs text-slate-500 underline" dir="ltr">{{ s.order_number }}</NuxtLink>
            </p>
            <p class="text-slate-600">{{ s.address || '—' }}</p>
            <p v-if="!s.located" class="text-xs text-danger">{{ $t('routes.notFound') }}</p>
            <p v-else-if="s.approximate" class="text-xs text-warning">{{ $t('routes.approximate') }}</p>
            <a v-if="s.contact.phone" :href="`tel:${s.contact.phone}`" class="inline-flex items-center gap-1 text-xs text-slate-600 underline"><Phone class="size-3" aria-hidden="true" />{{ s.contact.name ? `${s.contact.name} · ` : '' }}<span dir="ltr">{{ s.contact.phone }}</span></a>
          </div>
          <div class="shrink-0 text-end text-xs text-slate-500">
            <p v-if="s.minutes_from_start !== null" class="font-medium text-slate-900">{{ $t('routes.minutes', { n: s.minutes_from_start }) }}</p>
            <p v-if="s.leg_km !== null">{{ $t('routes.km', { n: s.leg_km }) }}</p>
          </div>
        </li>
      </ol>
      <p class="text-xs text-slate-500">{{ plan.provider === 'google' && !plan.estimated ? $t('routes.suggestionOnly') : $t('routes.suggestionPlain') }}</p>
    </template>
  </div>
</template>
