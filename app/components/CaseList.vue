<script setup lang="ts">
import { ShieldCheck } from 'lucide-vue-next'
import type { DisputeSummary } from '~/types/api'
import type { TableColumn } from '~/utils/table'

/** Returns and disputes list for one side; open cases first. */
const props = defineProps<{ side: 'buyer' | 'supplier' }>()
const { t, locale } = useI18n()
const api = useApi()
const status = ref<'active' | 'closed' | 'all'>('active')
const page = ref(1)
const base = computed(() => (props.side === 'buyer' ? '/garage/cases/' : '/supplier/cases/'))

const { data, pending } = await useAsyncData(
  `cases-${props.side}`,
  async () => {
    const res = await api<DisputeSummary[]>(props.side === 'buyer' ? '/disputes' : '/supplier/disputes', { query: { status: status.value === 'all' ? undefined : status.value, page: page.value } })
    return { items: res.data, meta: res.meta as { current_page: number; last_page: number; total: number; active: number } }
  },
  { watch: [status, page] },
)
watch(status, () => (page.value = 1))

const tabs = computed(() => (['active', 'closed', 'all'] as const).map((value) => ({
  value, label: t(`cases.filter.${value}`), count: value === 'active' ? data.value?.meta.active : null,
})))
const columns = computed<TableColumn[]>(() => [
  { key: 'number', label: t('cases.number') },
  { key: 'order', label: t('cases.order'), hideBelow: 'sm' },
  { key: 'party', label: props.side === 'buyer' ? t('order.supplier') : t('cases.buyer') },
  { key: 'reason', label: t('cases.reasonLabel'), hideBelow: 'md' },
  { key: 'status', label: t('cases.statusLabel') },
  { key: 'updated', label: t('cases.updated'), align: 'end', hideBelow: 'lg' },
])
</script>

<template>
  <div>
    <PageHeader :title="$t('cases.title')" :description="side === 'buyer' ? $t('cases.introBuyer') : $t('cases.introSupplier')" />

    <DataTable
      :columns="columns"
      :rows="data?.items"
      :row-key="(c) => c.id"
      :row-to="(c) => `${base}${c.id}`"
      :loading="pending"
      :meta="data?.meta"
      :caption="$t('cases.title')"
      :empty-icon="ShieldCheck"
      :empty-title="side === 'buyer' ? $t('cases.emptyBuyer') : $t('cases.emptySupplier')"
      @page="(p) => (page = p)"
    >
      <template #toolbar>
        <SegmentedTabs v-model="status" :tabs="tabs" :label="$t('cases.title')" />
      </template>
      <template #cell-number="{ row: c }">
        <NuxtLink :to="`${base}${c.id}`" class="font-mono text-[13px] font-medium text-slate-900 hover:underline" dir="ltr">{{ c.number }}</NuxtLink>
      </template>
      <template #cell-order="{ row: c }"><span class="font-mono text-xs text-slate-600" dir="ltr">{{ c.order.number }}</span></template>
      <template #cell-party="{ row: c }"><span class="block max-w-56 truncate">{{ c.counterparty }}</span></template>
      <template #cell-reason="{ row: c }"><span class="text-slate-600">{{ $t(`cases.reason.${c.reason}`) }}</span><span v-if="c.fit_guarantee" class="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{{ $t('fit.guaranteeChip') }}</span></template>
      <template #cell-status="{ row: c }">
        <StatusPill :status="c.status" :label="$t(`cases.status.${c.status}`)" />
        <p v-if="c.response_due_at" class="mt-1 text-xs whitespace-nowrap text-slate-500">{{ $t('cases.answerBy', { date: formatDate(c.response_due_at, locale) }) }}</p>
      </template>
      <template #cell-updated="{ row: c }"><span class="text-xs whitespace-nowrap text-slate-500">{{ formatDate(c.updated_at, locale) }}</span></template>
    </DataTable>
  </div>
</template>
