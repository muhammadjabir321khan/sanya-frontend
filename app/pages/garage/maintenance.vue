<script setup lang="ts">
import { CalendarClock, Gauge, Plus, Wrench } from 'lucide-vue-next'
import type { MaintenanceItem, MaintenanceRecordRow, MaintenanceTemplate, Pagination, Vehicle } from '~/types/api'
import type { TableColumn } from '~/utils/table'

// Fleet maintenance (roadmap A8): service schedules per vehicle by km and/or months, what is due,
// and one tap to get quotes or shop for the parts.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('nav.maintenance'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const canManage = computed(() => auth.can('vehicles.manage'))
const money = (v: string | number) => formatMoney(v, locale.value)
const km = (n: number) => n.toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB')
const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const today = new Date().toISOString().slice(0, 10)

const tabNames = ['attention', 'all', 'history'] as const
const filters = reactive({ tab: 'attention' as (typeof tabNames)[number], vehicle: '', q: '' })

const { data: vehicles } = await useAsyncData('maintenance-vehicles', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })
const { data, pending, refresh } = await useAsyncData(
  () => `maintenance-${auth.company?.id}`,
  async () => {
    const res = await api<MaintenanceItem[]>('/maintenance', { query: { state: filters.tab === 'history' ? 'all' : filters.tab, vehicle: filters.vehicle || undefined, q: filters.q || undefined } })
    return { rows: res.data, counts: res.meta.counts as Record<string, number>, templates: res.meta.templates as MaintenanceTemplate[] }
  },
  { watch: [() => auth.company?.id] },
)
const records = ref<{ rows: MaintenanceRecordRow[]; pagination: Pagination } | null>(null)
async function loadRecords(page = 1) {
  const res = await api<MaintenanceRecordRow[]>('/maintenance/records', { query: { vehicle: filters.vehicle || undefined, page } })
  records.value = { rows: res.data, pagination: res.meta.pagination as Pagination }
}
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => [filters.tab, filters.vehicle, filters.q], () => {
  clearTimeout(timer)
  timer = setTimeout(() => (filters.tab === 'history' ? loadRecords() : refresh()), 250)
})

const tabs = computed(() => [
  { value: 'attention' as const, label: t('mnt.tabs.attention'), count: data.value?.counts?.attention ?? null },
  { value: 'all' as const, label: t('mnt.tabs.all'), count: data.value?.counts?.all ?? null },
  { value: 'history' as const, label: t('mnt.tabs.history') },
])
const columns = computed<TableColumn[]>(() => [
  { key: 'vehicle', label: t('mnt.vehicle') },
  { key: 'service', label: t('mnt.service') },
  { key: 'due', label: t('mnt.nextDue') },
  { key: 'actions', label: '', align: 'end' },
])
const historyColumns = computed<TableColumn[]>(() => [
  { key: 'done_on', label: t('mnt.doneOn') },
  { key: 'vehicle', label: t('mnt.vehicle') },
  { key: 'service', label: t('mnt.service') },
  { key: 'odometer', label: t('mnt.odometer'), align: 'end', hideBelow: 'sm' },
  { key: 'cost', label: t('mnt.cost'), align: 'end', hideBelow: 'sm' },
])

const carName = (v: { nickname: string | null; title: string }) => v.nickname || v.title
const serviceName = (s: { template: string | null; name: string }) => (s.template && s.name === data.value?.templates.find((x) => x.key === s.template)?.name ? t(`mnt.templates.${s.template}`) : s.name)
const interval = (everyKm: number | null, everyMonths: number | null) =>
  [everyKm ? t('mnt.everyKm', { n: km(everyKm) }) : '', everyMonths ? t('mnt.everyMonths', { n: everyMonths }) : ''].filter(Boolean).join(t('mnt.or'))
const tone = { overdue: 'overdue', due_soon: 'pending', not_recorded: 'draft', ok: 'approved' } as const

function dueText(s: MaintenanceItem) {
  const parts: string[] = []
  if (s.due_on) parts.push(s.days_left! < 0 ? t('mnt.daysOver', { n: -s.days_left! }) : t('mnt.onDate', { date: date(s.due_on) }))
  if (s.due_km !== null) parts.push(s.km_left === null ? t('mnt.atKm', { n: km(s.due_km) }) : s.km_left <= 0 ? t('mnt.kmOver', { n: km(-s.km_left) }) : t('mnt.kmLeft', { n: km(s.km_left) }))
  return parts.join(' · ')
}
/** Quotes for the part: the RFQ form with the car and the part filled in. */
const quoteLink = (s: MaintenanceItem) => ({ path: '/garage/rfqs/new', query: { vehicle: s.vehicle.id, name: serviceName(s), category: s.category?.id } })
/** The marketplace for the part's category, filtered to the car. */
const shopLink = (s: MaintenanceItem) => ({ path: '/products', query: { category: s.category?.slug, make: s.vehicle.make_id, model: s.vehicle.model_id, year: s.vehicle.year } })

// Panels: record a service as done, edit a schedule, update the odometer, add services.
type Panel = { mode: 'done' | 'edit'; item: MaintenanceItem } | { mode: 'odometer'; car: { id: string; name: string; km: number | null } } | { mode: 'add' }
const panel = ref<Panel | null>(null)
const form = reactive({ done_on: today, odometer_km: '' as string | number, cost: '' as string | number, note: '', name: '', every_km: '' as string | number, every_months: '' as string | number, last_done_on: '', last_done_km: '' as string | number, correct: false })
const plan = reactive({ vehicles: [] as string[], templates: [] as string[], custom: false, vehicle: '' })
const busy = ref(false)
const errors = ref<Record<string, string[]>>({})
const failure = ref('')
const notice = ref('')
const num = (v: string | number) => (v === '' || v === null ? null : Number(v))

function open(p: Panel) {
  panel.value = p
  errors.value = {}
  failure.value = ''
  notice.value = ''
  if (p.mode === 'done') Object.assign(form, { done_on: today, odometer_km: p.item.vehicle.odometer_km ?? '', cost: '', note: '' })
  if (p.mode === 'edit') Object.assign(form, { name: p.item.name, every_km: p.item.every_km ?? '', every_months: p.item.every_months ?? '', last_done_on: p.item.last_done_on ?? '', last_done_km: p.item.last_done_km ?? '', note: p.item.notes ?? '' })
  if (p.mode === 'odometer') Object.assign(form, { odometer_km: p.car.km ?? '', correct: false })
  if (p.mode === 'add') {
    Object.assign(plan, { vehicles: filters.vehicle ? [filters.vehicle] : vehicles.value.length === 1 ? [vehicles.value[0]!.id] : [], templates: [], custom: false, vehicle: filters.vehicle || vehicles.value[0]?.id || '' })
    Object.assign(form, { name: '', every_km: '', every_months: '', last_done_on: '', last_done_km: '', note: '' })
  }
}
async function submit() {
  const p = panel.value
  if (!p) return
  busy.value = true
  errors.value = {}
  failure.value = ''
  try {
    if (p.mode === 'done') {
      await api(`/maintenance/${p.item.id}/done`, { method: 'POST', body: { done_on: form.done_on, odometer_km: num(form.odometer_km), cost: num(form.cost), note: form.note || null } })
      notice.value = t('mnt.recorded', { service: serviceName(p.item), car: carName(p.item.vehicle) })
    } else if (p.mode === 'edit') {
      await api(`/maintenance/${p.item.id}`, { method: 'PUT', body: { name: form.name, every_km: num(form.every_km), every_months: num(form.every_months), last_done_on: form.last_done_on || null, last_done_km: num(form.last_done_km), notes: form.note || null, category_id: p.item.category?.id ?? null } })
      notice.value = t('mnt.saved')
    } else if (p.mode === 'odometer') {
      await api('/maintenance/odometer', { method: 'POST', body: { vehicle_id: p.car.id, odometer_km: num(form.odometer_km), correct: form.correct } })
      notice.value = t('mnt.readingSaved', { car: p.car.name })
    } else if (plan.custom) {
      await api('/maintenance', { method: 'POST', body: { vehicle_id: plan.vehicle, name: form.name, every_km: num(form.every_km), every_months: num(form.every_months), last_done_on: form.last_done_on || null, last_done_km: num(form.last_done_km), notes: form.note || null } })
      notice.value = t('mnt.saved')
    } else {
      const res = await api<{ added: number }>('/maintenance/plan', { method: 'POST', body: { vehicle_ids: plan.vehicles, templates: plan.templates } })
      notice.value = t('mnt.added', { n: res.data.added })
    }
    panel.value = null
    await refresh()
    if (filters.tab === 'history') await loadRecords()
  } catch (e) {
    const err = toApiError(e)
    errors.value = err.errors
    failure.value = Object.keys(err.errors).length ? '' : err.message
  } finally {
    busy.value = false
  }
}
async function remove(s: MaintenanceItem) {
  if (!confirm(t('mnt.removeConfirm', { service: serviceName(s), car: carName(s.vehicle) }))) return
  await api(`/maintenance/${s.id}`, { method: 'DELETE' })
  await refresh()
}
const err = (k: string) => errors.value[k]?.[0]
const ids = { vehicle: useId(), search: useId(), doneOn: useId(), km: useId(), cost: useId(), note: useId(), name: useId(), everyKm: useId(), everyMonths: useId(), lastOn: useId(), lastKm: useId(), car: useId() }
</script>

<template>
  <div class="space-y-4">
    <PageHeader :title="$t('nav.maintenance')" :description="$t('mnt.intro')">
      <template #actions>
        <button v-if="canManage && vehicles.length" type="button" class="btn-primary" @click="open({ mode: 'add' })"><Plus class="size-4" aria-hidden="true" />{{ $t('mnt.add') }}</button>
      </template>
    </PageHeader>

    <EmptyState v-if="!vehicles.length" :icon="Wrench" :title="$t('mnt.noVehicles')" :description="$t('mnt.noVehiclesHelp')">
      <NuxtLink to="/garage/vehicles" class="btn-primary">{{ $t('mnt.addVehicle') }}</NuxtLink>
    </EmptyState>

    <template v-else>
      <p v-if="notice" class="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{{ notice }}</p>

      <!-- Panels -->
      <form v-if="panel" class="card space-y-3 text-sm" @submit.prevent="submit">
        <p v-if="failure" class="field-error" role="alert">{{ failure }}</p>

        <template v-if="panel.mode === 'done'">
          <h2 class="font-semibold">{{ $t('mnt.doneTitle', { service: serviceName(panel.item), car: carName(panel.item.vehicle) }) }}</h2>
          <div class="grid gap-3 sm:grid-cols-4">
            <div><label class="label" :for="ids.doneOn">{{ $t('mnt.doneOn') }}</label><input :id="ids.doneOn" v-model="form.done_on" type="date" :max="today" class="input" required><p v-if="err('done_on')" class="field-error">{{ err('done_on') }}</p></div>
            <div><label class="label" :for="ids.km">{{ $t('mnt.odometer') }}</label><input :id="ids.km" v-model="form.odometer_km" type="number" min="0" class="input" dir="ltr"><p v-if="err('odometer_km')" class="field-error">{{ err('odometer_km') }}</p></div>
            <div><label class="label" :for="ids.cost">{{ $t('mnt.costOptional') }}</label><input :id="ids.cost" v-model="form.cost" type="number" min="0" step="0.01" class="input" dir="ltr"></div>
            <div><label class="label" :for="ids.note">{{ $t('mnt.note') }}</label><input :id="ids.note" v-model="form.note" class="input" maxlength="500"></div>
          </div>
        </template>

        <template v-else-if="panel.mode === 'odometer'">
          <h2 class="font-semibold">{{ $t('mnt.odometerTitle', { car: panel.car.name }) }}</h2>
          <div class="flex flex-wrap items-end gap-3">
            <div><label class="label" :for="ids.km">{{ $t('mnt.odometer') }}</label><input :id="ids.km" v-model="form.odometer_km" type="number" min="0" class="input w-40" dir="ltr" required></div>
            <label class="flex items-center gap-2"><input v-model="form.correct" type="checkbox" class="size-4 rounded border-slate-300">{{ $t('mnt.correct') }}</label>
          </div>
          <p v-if="err('odometer_km')" class="field-error">{{ err('odometer_km') }}</p>
        </template>

        <template v-else-if="panel.mode === 'add' && !plan.custom">
          <h2 class="font-semibold">{{ $t('mnt.addTitle') }}</h2>
          <fieldset>
            <legend class="label">{{ $t('mnt.forVehicles') }}</legend>
            <div class="grid gap-1 sm:grid-cols-3">
              <label v-for="v in vehicles" :key="v.id" class="flex items-center gap-2"><input v-model="plan.vehicles" type="checkbox" :value="v.id" class="size-4 rounded border-slate-300">{{ v.nickname ? `${v.nickname} · ${v.title}` : v.title }}</label>
            </div>
            <p v-if="err('vehicle_ids')" class="field-error">{{ err('vehicle_ids') }}</p>
          </fieldset>
          <fieldset>
            <legend class="label">{{ $t('mnt.services') }}</legend>
            <div class="grid gap-1 sm:grid-cols-2">
              <label v-for="tpl in data?.templates ?? []" :key="tpl.key" class="flex items-center gap-2">
                <input v-model="plan.templates" type="checkbox" :value="tpl.key" class="size-4 rounded border-slate-300">
                <span>{{ $t(`mnt.templates.${tpl.key}`) }} <span class="text-xs text-slate-500">· {{ interval(tpl.km, tpl.months) }}</span></span>
              </label>
            </div>
            <p v-if="err('templates')" class="field-error">{{ err('templates') }}</p>
          </fieldset>
          <p class="text-xs text-slate-500">{{ $t('mnt.planHelp') }} <button type="button" class="underline" @click="plan.custom = true">{{ $t('mnt.customInstead') }}</button></p>
        </template>

        <template v-else>
          <h2 class="font-semibold">{{ panel.mode === 'edit' ? $t('mnt.editTitle', { car: carName(panel.item.vehicle) }) : $t('mnt.customTitle') }}</h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <div v-if="panel.mode === 'add'">
              <label class="label" :for="ids.car">{{ $t('mnt.vehicle') }}</label>
              <select :id="ids.car" v-model="plan.vehicle" class="input" required>
                <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} · ${v.title}` : v.title }}</option>
              </select>
            </div>
            <div :class="panel.mode === 'add' ? 'sm:col-span-2' : 'sm:col-span-3'"><label class="label" :for="ids.name">{{ $t('mnt.serviceName') }}</label><input :id="ids.name" v-model="form.name" class="input" maxlength="100" required><p v-if="err('name')" class="field-error">{{ err('name') }}</p></div>
            <div><label class="label" :for="ids.everyKm">{{ $t('mnt.everyKmLabel') }}</label><input :id="ids.everyKm" v-model="form.every_km" type="number" min="500" step="500" class="input" dir="ltr"><p v-if="err('every_km')" class="field-error">{{ err('every_km') }}</p></div>
            <div><label class="label" :for="ids.everyMonths">{{ $t('mnt.everyMonthsLabel') }}</label><input :id="ids.everyMonths" v-model="form.every_months" type="number" min="1" max="120" class="input" dir="ltr"></div>
            <div class="hidden sm:block" />
            <div><label class="label" :for="ids.lastOn">{{ $t('mnt.lastDoneOn') }}</label><input :id="ids.lastOn" v-model="form.last_done_on" type="date" :max="today" class="input"></div>
            <div><label class="label" :for="ids.lastKm">{{ $t('mnt.lastDoneKm') }}</label><input :id="ids.lastKm" v-model="form.last_done_km" type="number" min="0" class="input" dir="ltr"></div>
            <div><label class="label" :for="ids.note">{{ $t('mnt.note') }}</label><input :id="ids.note" v-model="form.note" class="input" maxlength="500"></div>
          </div>
          <p class="text-xs text-slate-500">{{ $t('mnt.intervalHelp') }}</p>
        </template>

        <div class="flex gap-2">
          <button type="submit" class="btn-primary" :disabled="busy || (panel.mode === 'add' && !plan.custom && (!plan.vehicles.length || !plan.templates.length))">
            {{ panel.mode === 'done' ? $t('mnt.recordDone') : panel.mode === 'add' && !plan.custom ? $t('mnt.addSelected') : $t('common.save') }}
          </button>
          <button type="button" class="btn-ghost" @click="panel = null">{{ $t('common.cancel') }}</button>
        </div>
      </form>

      <!-- Schedules -->
      <DataTable
        v-if="filters.tab !== 'history'"
        :columns="columns"
        :rows="data?.rows"
        :row-key="(r) => r.id"
        :loading="pending"
        :caption="$t('nav.maintenance')"
      >
        <template #toolbar>
          <SegmentedTabs v-model="filters.tab" :tabs="tabs" :label="$t('nav.maintenance')" />
          <label class="sr-only" :for="ids.vehicle">{{ $t('mnt.vehicle') }}</label>
          <select :id="ids.vehicle" v-model="filters.vehicle" class="input w-auto">
            <option value="">{{ $t('mnt.allVehicles') }}</option>
            <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.nickname || v.title }}</option>
          </select>
          <div class="ms-auto w-full sm:w-auto"><SearchField v-model="filters.q" :placeholder="$t('mnt.search')" /></div>
        </template>
        <template #cell-vehicle="{ row: s }">
          <span class="block font-medium text-slate-900">{{ carName(s.vehicle) }}</span>
          <span class="block text-xs text-slate-500">{{ s.vehicle.nickname ? s.vehicle.title : '' }}<span v-if="s.vehicle.plate" dir="ltr"> {{ s.vehicle.plate }}</span></span>
          <button v-if="canManage" type="button" class="inline-flex items-center gap-1 text-xs text-slate-600 underline" @click="open({ mode: 'odometer', car: { id: s.vehicle.id, name: carName(s.vehicle), km: s.vehicle.odometer_km } })">
            <Gauge class="size-3.5" aria-hidden="true" />{{ s.vehicle.odometer_km !== null ? $t('mnt.kmReading', { n: km(s.vehicle.odometer_km) }) : $t('mnt.addReading') }}
          </button>
        </template>
        <template #cell-service="{ row: s }">
          <span class="block font-medium">{{ serviceName(s) }}</span>
          <span class="block text-xs text-slate-500">{{ interval(s.every_km, s.every_months) }}</span>
          <span v-if="s.last_done_on || s.last_done_km !== null" class="block text-xs text-slate-500">
            {{ $t('mnt.last', { when: [s.last_done_on ? date(s.last_done_on) : '', s.last_done_km !== null ? `${km(s.last_done_km)} km` : ''].filter(Boolean).join(' · ') }) }}
          </span>
        </template>
        <template #cell-due="{ row: s }">
          <StatusPill :status="tone[s.state]" :label="$t(`mnt.state.${s.state}`)" />
          <span class="mt-1 block text-xs text-slate-600">{{ s.state === 'not_recorded' ? $t('mnt.recordLast') : dueText(s) }}</span>
        </template>
        <template #cell-actions="{ row: s }">
          <div class="flex flex-wrap justify-end gap-1">
            <button v-if="canManage" type="button" class="btn-secondary text-sm" @click="open({ mode: 'done', item: s })">{{ $t('mnt.done') }}</button>
            <NuxtLink v-if="s.state !== 'ok' && auth.can('rfqs.create')" :to="quoteLink(s)" class="btn-ghost text-sm">{{ $t('mnt.getQuotes') }}</NuxtLink>
            <NuxtLink v-if="s.state !== 'ok' && s.category" :to="shopLink(s)" class="btn-ghost text-sm">{{ $t('mnt.shop') }}</NuxtLink>
            <button v-if="canManage" type="button" class="btn-ghost text-sm" :aria-label="$t('mnt.editService', { service: serviceName(s) })" @click="open({ mode: 'edit', item: s })">{{ $t('common.edit') }}</button>
            <button v-if="canManage" type="button" class="btn-ghost text-sm text-slate-500" :aria-label="$t('mnt.removeService', { service: serviceName(s) })" @click="remove(s)">{{ $t('mnt.remove') }}</button>
          </div>
        </template>
        <template #empty>
          <EmptyState :icon="CalendarClock" :title="$t(filters.tab === 'attention' && data?.counts?.all ? 'mnt.allGood' : 'mnt.empty')" :description="$t(filters.tab === 'attention' && data?.counts?.all ? 'mnt.allGoodHelp' : 'mnt.emptyHelp')" />
        </template>
      </DataTable>

      <!-- Services done -->
      <DataTable v-else :columns="historyColumns" :rows="records?.rows" :row-key="(r) => r.id" :loading="!records" :meta="records?.pagination" :caption="$t('mnt.tabs.history')" @page="loadRecords">
        <template #toolbar>
          <SegmentedTabs v-model="filters.tab" :tabs="tabs" :label="$t('nav.maintenance')" />
          <label class="sr-only" :for="ids.vehicle">{{ $t('mnt.vehicle') }}</label>
          <select :id="ids.vehicle" v-model="filters.vehicle" class="input w-auto">
            <option value="">{{ $t('mnt.allVehicles') }}</option>
            <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.nickname || v.title }}</option>
          </select>
        </template>
        <template #cell-done_on="{ row: r }"><span class="tabular-nums">{{ date(r.done_on) }}</span></template>
        <template #cell-vehicle="{ row: r }">{{ r.vehicle ? carName(r.vehicle) : '—' }}</template>
        <template #cell-service="{ row: r }">
          <span class="block">{{ r.name }}</span>
          <span v-if="r.note || r.by" class="block text-xs text-slate-500">{{ [r.note, r.by].filter(Boolean).join(' · ') }}</span>
        </template>
        <template #cell-odometer="{ row: r }"><span class="tabular-nums" dir="ltr">{{ r.odometer_km !== null ? `${km(r.odometer_km)} km` : '—' }}</span></template>
        <template #cell-cost="{ row: r }"><span class="tabular-nums" dir="ltr">{{ r.cost ? money(r.cost) : '—' }}</span></template>
        <template #empty><EmptyState :icon="Wrench" :title="$t('mnt.noRecords')" :description="$t('mnt.noRecordsHelp')" /></template>
      </DataTable>

      <p class="text-xs text-slate-500">{{ $t('mnt.footnote') }}</p>
    </template>
  </div>
</template>
