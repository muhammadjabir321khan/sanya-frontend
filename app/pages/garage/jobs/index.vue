<script setup lang="ts">
import { ClipboardList, Timer } from 'lucide-vue-next'
import type { JobCard, JobStatus } from '~/types/api'

/*
 * Workshop jobs (roadmap B2): the work on each car, opened from an approved estimate. Open jobs
 * first, with the ones in progress at the top.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('job.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()

type Tab = 'open' | JobStatus | 'all'
const state = ref<Tab>('open')
const mine = ref(false)
const { data, pending } = await useAsyncData(
  () => `jobs-${auth.company?.id}-${state.value}-${mine.value}`,
  async () => {
    const res = await api<JobCard[]>('/job-cards', { query: { status: state.value, mine: mine.value ? 1 : undefined } })
    return { rows: res.data, counts: (res.meta.counts ?? {}) as Record<string, number> }
  },
  { watch: [state, mine] },
)
const tabs = computed(() => (['open', 'in_progress', 'waiting_parts', 'waiting', 'done', 'all'] as const).map((value) => ({
  value,
  label: t(`job.tabs.${value}`),
  count: value === 'done' || value === 'all' ? null : (data.value?.counts[value] || null),
})))
const columns = computed(() => [
  { key: 'number', label: t('job.col.job') },
  { key: 'car', label: t('job.col.car') },
  { key: 'mechanic', label: t('job.col.mechanic') },
  { key: 'bay', label: t('job.col.bay') },
  { key: 'status', label: t('job.col.status') },
  { key: 'time', label: t('job.col.time'), align: 'end' as const },
])
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <PageHeader :title="$t('job.title')" :description="$t('job.intro')" />

    <div class="flex flex-wrap items-center gap-4">
      <SegmentedTabs v-model="state" :tabs="tabs" :label="$t('job.title')" />
      <label class="ms-auto inline-flex items-center gap-2 text-sm text-slate-700">
        <input v-model="mine" type="checkbox" class="size-4 rounded border-slate-300 text-brand-600">{{ $t('job.mine') }}
      </label>
    </div>

    <DataTable :columns="columns" :rows="data?.rows ?? []" :row-key="(r: JobCard) => r.id" :row-to="(r: JobCard) => `/garage/jobs/${r.id}`" :loading="pending">
      <template #cell-number="{ row }">
        <span class="font-medium tabular-nums" dir="ltr">{{ row.number }}</span>
        <span class="block text-xs text-slate-500">{{ relativeTime(row.created_at, locale) }}</span>
      </template>
      <template #cell-car="{ row }">
        <span class="font-medium">{{ row.vehicle_label || row.customer_name }}</span>
        <span class="block text-xs text-slate-500">{{ [row.plate, row.vehicle_label ? row.customer_name : null].filter(Boolean).join(' · ') }}</span>
      </template>
      <template #cell-mechanic="{ row }">
        <span :class="row.mechanic ? '' : 'text-slate-400'">{{ row.mechanic?.name ?? $t('job.unassigned') }}</span>
      </template>
      <template #cell-bay="{ row }">{{ row.bay ?? '—' }}</template>
      <template #cell-status="{ row }"><StatusPill :status="row.status" :label="$t(`job.status.${row.status}`)" /></template>
      <template #cell-time="{ row }">
        <span class="inline-flex items-center gap-1.5 tabular-nums">
          <Timer v-if="row.timer_running" class="size-4 text-info" :aria-label="$t('job.time.someoneRunning')" />
          {{ formatMinutes(row.logged_minutes, locale) }}
        </span>
      </template>
      <template #empty>
        <EmptyState :icon="ClipboardList" :title="$t('job.empty')" :description="$t('job.emptyHint')">
          <NuxtLink to="/garage/estimates" class="btn-secondary">{{ $t('job.toEstimates') }}</NuxtLink>
        </EmptyState>
      </template>
    </DataTable>
  </div>
</template>
