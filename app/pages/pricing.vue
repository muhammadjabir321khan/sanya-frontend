<script setup lang="ts">
import type { BillingCycle, Plan } from '~/types/api'

const { t } = useI18n()
useSeoMeta({ title: () => t('billing.pricingTitle'), description: () => t('billing.pricingSub') })

const api = useApi()
const auth = useAuthStore()
const cycle = ref<BillingCycle>('monthly')
const { data: plans } = await useAsyncData('plans', async () => (await api<Plan[]>('/subscription-plans', { company: false })).data, { default: () => [] as Plan[] })

function choose(_p: Plan) {
  return navigateTo(auth.isLoggedIn ? '/supplier/billing' : '/register')
}
</script>

<template>
  <div>
    <PublicHero :title="$t('billing.pricingTitle')" :sub="$t('billing.pricingSub')" :eyebrow="$t('nav.pricing')">
      <div class="inline-flex rounded-full border border-white/10 bg-white/5 p-1 text-sm" role="group" :aria-label="$t('nav.pricing')">
        <button
          v-for="c in (['monthly', 'annual'] as const)"
          :key="c"
          type="button"
          class="rounded-full px-4 py-1.5 transition"
          :class="cycle === c ? 'bg-lime font-medium text-[#1f0d02]' : 'text-white/70 hover:text-white'"
          :aria-pressed="cycle === c"
          @click="cycle = c"
        >
          {{ $t(`billing.cycle.${c}`) }}
        </button>
      </div>
    </PublicHero>
    <div class="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
      <PlanCards :plans="plans" :cycle="cycle" @choose="choose" />
      <p class="text-center text-xs text-slate-500">{{ $t('billing.pricingNote') }}</p>
    </div>
  </div>
</template>
