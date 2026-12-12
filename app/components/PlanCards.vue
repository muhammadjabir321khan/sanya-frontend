<script setup lang="ts">
import type { BillingCycle, Plan, PlanLimitKey } from '~/types/api'

// Plan comparison, shared by the public pricing page and the supplier billing page.
const props = withDefaults(defineProps<{
  plans: Plan[]
  cycle: BillingCycle
  currentKey?: string | null
  trialAvailable?: boolean
  busyKey?: string | null
}>(), { currentKey: null, trialAvailable: true, busyKey: null })
defineEmits<{ choose: [plan: Plan] }>()

const { locale } = useI18n()
const limitKeys: PlanLimitKey[] = ['quotes_per_month', 'listings', 'members', 'branches']

function price(p: Plan): string | null {
  const v = props.cycle === 'annual' ? p.price_annual : p.price_monthly
  return v === null ? null : formatMoney(v, locale.value)
}
</script>

<template>
  <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
    <div
      v-for="p in plans"
      :key="p.key"
      class="card flex flex-col gap-4"
      :class="p.key === currentKey ? 'ring-2 ring-brand-500' : ''"
    >
      <div>
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-lg font-semibold">{{ p.name }}</h3>
          <span v-if="p.key === currentKey" class="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-800">{{ $t('billing.current') }}</span>
        </div>
        <p v-if="p.description" class="mt-1 text-sm text-slate-600">{{ p.description }}</p>
      </div>

      <div>
        <p v-if="p.is_custom" class="text-2xl font-bold">{{ $t('billing.custom') }}</p>
        <p v-else-if="p.is_free" class="text-2xl font-bold">{{ $t('billing.free') }}</p>
        <p v-else-if="price(p)" class="text-2xl font-bold" dir="ltr">
          {{ price(p) }}<span class="text-sm font-normal text-slate-500"> / {{ $t(`billing.per.${cycle}`) }}</span>
        </p>
        <p v-else class="text-sm text-slate-500">{{ $t('billing.monthlyOnly') }}</p>
        <p v-if="p.trial_days && !p.is_free && trialAvailable" class="mt-1 text-xs text-success">{{ $t('billing.trialDays', { n: p.trial_days }) }}</p>
      </div>

      <ul class="space-y-1 text-sm">
        <li v-for="k in limitKeys" :key="k" class="flex justify-between gap-2">
          <span class="text-slate-600">{{ $t(`billing.limit.${k}`) }}</span>
          <span class="font-medium">{{ p.limits[k] === null ? $t('billing.unlimited') : p.limits[k] }}</span>
        </li>
      </ul>
      <ul class="flex-1 space-y-1 text-sm">
        <li v-for="f in p.features" :key="f" class="flex items-start gap-2">
          <span class="text-success" aria-hidden="true">✓</span> {{ $t(`billing.feature.${f}`) }}
        </li>
      </ul>

      <slot name="action" :plan="p">
        <button
          type="button"
          class="w-full"
          :class="p.key === currentKey ? 'btn-ghost' : 'btn-primary'"
          :disabled="busyKey === p.key"
          @click="$emit('choose', p)"
        >
          {{ p.is_custom ? $t('billing.contact') : p.key === currentKey ? $t('billing.keep') : $t('billing.choose') }}
        </button>
      </slot>
    </div>
  </div>
</template>
