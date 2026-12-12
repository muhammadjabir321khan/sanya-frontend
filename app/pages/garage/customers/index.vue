<script setup lang="ts">
import { Contact, Plus } from 'lucide-vue-next'
import type { CustomerDetail, CustomerSummary, Pagination } from '~/types/api'
import type { TableColumn } from '~/utils/table'

// Garage customers directory (roadmap A7): car owners, their cars and their history.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.customers'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const money = (v: string | number) => formatMoney(v, locale.value)
const filters = reactive({ q: '', sort: 'recent' as 'recent' | 'name', page: 1 })

const { data, pending, refresh } = await useAsyncData(
  () => `customers-${auth.company?.id}`,
  async () => {
    const res = await api<CustomerSummary[]>('/customers', { query: { q: filters.q || undefined, sort: filters.sort, page: filters.page } })
    return { rows: res.data, pagination: res.meta.pagination as Pagination }
  },
  { watch: [() => auth.company?.id] },
)
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [filters.q, filters.sort], () => {
  clearTimeout(timer)
  timer = setTimeout(() => { filters.page = 1; refresh() }, 250)
})
const go = (p: number) => { filters.page = p; refresh() }
const sorts = computed(() => [{ value: 'recent' as const, label: t('customers.sortRecent') }, { value: 'name' as const, label: t('customers.sortName') }])

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('customers.name') },
  { key: 'cars', label: t('customers.cars'), hideBelow: 'md' },
  { key: 'visits', label: t('customers.estimates'), align: 'end', hideBelow: 'sm' },
  { key: 'spend', label: t('customers.approved'), align: 'end', hideBelow: 'sm' },
  { key: 'last', label: t('customers.lastVisit'), hideBelow: 'lg' },
])
const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Add a customer
const adding = ref(false)
const form = reactive({ name: '', phone: '', email: '', notes: '' })
const busy = ref(false)
const errors = ref<Record<string, string[]>>({})
async function add() {
  busy.value = true
  errors.value = {}
  try {
    const res = await api<CustomerDetail>('/customers', { method: 'POST', body: { ...form } })
    await navigateTo(`/garage/customers/${res.data.id}`)
  } catch (e) {
    errors.value = toApiError(e).errors
  } finally {
    busy.value = false
  }
}
const ids = { name: useId(), phone: useId(), email: useId(), notes: useId() }
</script>

<template>
  <div class="space-y-4">
    <PageHeader :title="$t('nav.customers')" :description="$t('customers.intro')">
      <template #actions>
        <button v-if="!adding" type="button" class="btn-primary" @click="adding = true"><Plus class="size-4" aria-hidden="true" />{{ $t('customers.add') }}</button>
      </template>
    </PageHeader>

    <form v-if="adding" class="card grid gap-3 text-sm sm:grid-cols-3" @submit.prevent="add">
      <div>
        <label class="label" :for="ids.name">{{ $t('customers.name') }}</label>
        <input :id="ids.name" v-model="form.name" class="input" maxlength="100" required>
        <p v-if="errors.name" class="field-error">{{ errors.name[0] }}</p>
      </div>
      <div>
        <label class="label" :for="ids.phone">{{ $t('customers.phone') }}</label>
        <input :id="ids.phone" v-model="form.phone" class="input" maxlength="20" inputmode="tel" dir="ltr" placeholder="+971 50 123 4567">
        <p v-if="errors.phone" class="field-error">{{ errors.phone[0] }}</p>
      </div>
      <div>
        <label class="label" :for="ids.email">{{ $t('customers.email') }}</label>
        <input :id="ids.email" v-model="form.email" class="input" type="email" maxlength="150" dir="ltr">
        <p v-if="errors.email" class="field-error">{{ errors.email[0] }}</p>
      </div>
      <div class="sm:col-span-3">
        <label class="label" :for="ids.notes">{{ $t('customers.notes') }}</label>
        <textarea :id="ids.notes" v-model="form.notes" class="input min-h-16" maxlength="2000" :placeholder="$t('customers.notesHint')" />
      </div>
      <div class="flex gap-2 sm:col-span-3">
        <button type="submit" class="btn-primary" :disabled="busy">{{ $t('customers.add') }}</button>
        <button type="button" class="btn-ghost" @click="adding = false">{{ $t('common.cancel') }}</button>
      </div>
    </form>

    <DataTable :columns="columns" :rows="data?.rows" :row-key="(r) => r.id" :row-to="(r) => `/garage/customers/${r.id}`" :loading="pending" :meta="data?.pagination" :caption="$t('nav.customers')" @page="go">
      <template #toolbar>
        <SegmentedTabs v-model="filters.sort" :tabs="sorts" :label="$t('customers.sort')" />
        <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('customers.search')" /></div>
      </template>
      <template #cell-name="{ row: c }">
        <NuxtLink :to="`/garage/customers/${c.id}`" class="font-medium text-slate-900 hover:underline">{{ c.name }}</NuxtLink>
        <span v-if="c.phone" class="block text-xs text-slate-500" dir="ltr">{{ c.phone }}</span>
      </template>
      <template #cell-cars="{ row: c }">
        <span v-if="!c.vehicles.length" class="text-slate-400">—</span>
        <span v-for="v in c.vehicles.slice(0, 2)" :key="v.id" class="block text-sm">{{ v.nickname || v.title }}<span v-if="v.plate" class="text-xs text-slate-500" dir="ltr"> · {{ v.plate }}</span></span>
        <span v-if="c.vehicle_count > 2" class="text-xs text-slate-500">{{ $t('customers.moreCars', { n: c.vehicle_count - 2 }) }}</span>
      </template>
      <template #cell-visits="{ row: c }"><span class="tabular-nums">{{ c.estimate_count }}</span></template>
      <template #cell-spend="{ row: c }"><span class="tabular-nums" dir="ltr">{{ c.approved_spend ? money(c.approved_spend) : '—' }}</span></template>
      <template #cell-last="{ row: c }">{{ c.last_visit ? date(c.last_visit) : '—' }}</template>
      <template #empty>
        <EmptyState :icon="Contact" :title="$t(filters.q ? 'customers.noMatch' : 'customers.empty')" :description="$t('customers.emptyHelp')" />
      </template>
    </DataTable>
    <p class="text-xs text-slate-500">{{ $t('customers.privacy') }}</p>
  </div>
</template>
