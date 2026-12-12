<script setup lang="ts">
import type { GroupDeal } from '~/types/api'

// How far a group deal is from its target, and the time left (roadmap B6).
const props = defineProps<{ deal: GroupDeal }>()
const { t } = useI18n()

const pct = computed(() => Math.min(100, Math.round((props.deal.progress / Math.max(1, props.deal.target)) * 100)))
const left = computed(() => {
  const ms = new Date(props.deal.deadline).getTime() - Date.now()
  if (ms <= 0) return t('group.closed')
  const days = Math.floor(ms / 86_400_000)
  const hours = Math.floor((ms % 86_400_000) / 3_600_000)
  return days > 0 ? t('group.leftDays', { days, hours }) : t('group.leftHours', { hours: Math.max(1, hours) })
})
</script>

<template>
  <div class="space-y-1.5">
    <div class="flex items-baseline justify-between gap-2 text-sm">
      <span class="font-medium text-slate-800">
        {{ deal.target_type === 'quantity' ? $t('group.progressQty', { have: deal.progress, target: deal.target }) : $t('group.progressBuyers', { have: deal.progress, target: deal.target }) }}
      </span>
      <span v-if="deal.status === 'open'" class="text-xs text-slate-500">{{ left }}</span>
    </div>
    <div class="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" :aria-valuenow="deal.progress" aria-valuemin="0" :aria-valuemax="deal.target">
      <div class="h-full rounded-full transition-all" :class="deal.reached ? 'bg-success' : 'bg-brand-600'" :style="{ width: `${pct}%` }" />
    </div>
    <p v-if="deal.reached && deal.status === 'open'" class="text-xs font-medium text-success">{{ $t('group.targetMet') }}</p>
  </div>
</template>
