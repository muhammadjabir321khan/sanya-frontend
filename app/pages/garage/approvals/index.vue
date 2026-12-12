<script setup lang="ts">
import { ClipboardCheck } from 'lucide-vue-next'
import type { PurchaseApproval } from '~/types/api'

/*
 * Purchase approvals (roadmap B1). Approvers see every purchase that went over a member's spending
 * limit; other members see their own requests. Nothing reaches a supplier before approval.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('approval.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()

const state = ref<'pending' | 'decided' | 'all'>('pending')
const { data, pending } = await useAsyncData(
  () => `approvals-${auth.company?.id}-${state.value}`,
  async () => {
    const res = await api<PurchaseApproval[]>('/purchase-approvals', { query: { state: state.value } })
    return { rows: res.data, canApprove: !!res.meta.can_approve, pendingCount: Number(res.meta.pending ?? 0) }
  },
  { watch: [state] },
)
const tabs = computed(() => [
  { value: 'pending' as const, label: t('approval.tabs.pending'), count: data.value?.pendingCount || null },
  { value: 'decided' as const, label: t('approval.tabs.decided') },
  { value: 'all' as const, label: t('approval.tabs.all') },
])
const columns = computed(() => [
  { key: 'requester', label: t('approval.col.requester') },
  { key: 'supplier', label: t('approval.col.supplier') },
  { key: 'total', label: t('approval.col.total'), align: 'end' as const },
  { key: 'status', label: t('approval.col.status') },
  { key: 'created_at', label: t('approval.col.asked') },
])
const money = (v: string) => formatMoney(v, locale.value)
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-5">
    <PageHeader :title="$t('approval.title')" :description="data?.canApprove ? $t('approval.introApprover') : $t('approval.introMember')">
      <template #actions>
        <SegmentedTabs v-model="state" :tabs="tabs" :label="$t('approval.title')" />
      </template>
    </PageHeader>

    <DataTable :columns="columns" :rows="data?.rows ?? []" :row-key="(r: PurchaseApproval) => r.id" :row-to="(r: PurchaseApproval) => `/garage/approvals/${r.id}`" :loading="pending">
      <template #cell-requester="{ row }">
        <span class="font-medium">{{ row.requester?.name ?? '—' }}</span>
        <span v-if="row.mine" class="ms-1 text-xs text-slate-400">({{ $t('team.you') }})</span>
      </template>
      <template #cell-supplier="{ row }">{{ row.supplier.name }}<span class="block text-xs text-slate-500">{{ $t('approval.parts', { n: row.lines_count }, row.lines_count) }}</span></template>
      <template #cell-total="{ row }"><span class="tabular-nums" dir="ltr">{{ money(row.total) }}</span></template>
      <template #cell-status="{ row }"><StatusPill :status="row.status" :label="$t(`approval.status.${row.status}`)" /></template>
      <template #cell-created_at="{ row }">{{ relativeTime(row.created_at, locale) }}</template>
      <template #empty>
        <EmptyState :icon="ClipboardCheck" :title="state === 'pending' ? $t('approval.emptyPending') : $t('approval.empty')" :description="$t('approval.emptyHint')" />
      </template>
    </DataTable>
  </div>
</template>
