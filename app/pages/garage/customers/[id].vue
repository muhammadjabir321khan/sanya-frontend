<script setup lang="ts">
import { ArrowLeft, Calculator, Car, Phone, Plus, ShoppingBag, X } from 'lucide-vue-next'
import type { CustomerDetail, Vehicle } from '~/types/api'

// One customer (roadmap A7): details, their cars, and every estimate and parts order for them.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const route = useRoute()
const api = useApi()
const money = (v: string | number) => formatMoney(v, locale.value)
const id = computed(() => String(route.params.id))

const { data: customer } = await useAsyncData(`customer-${id.value}`, async () => (await api<CustomerDetail>(`/customers/${id.value}`)).data)
useSeoMeta({ title: () => customer.value?.name ?? t('nav.customers'), robots: 'noindex' })

const date = (iso: string) => new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const telHref = computed(() => (customer.value?.phone ? `tel:${customer.value.phone.replace(/\s+/g, '')}` : undefined))

// Edit
const editing = ref(false)
const form = reactive({ name: '', phone: '', email: '', notes: '' })
const busy = ref(false)
const errors = ref<Record<string, string[]>>({})
function startEdit() {
  const c = customer.value!
  Object.assign(form, { name: c.name, phone: c.phone ?? '', email: c.email ?? '', notes: c.notes ?? '' })
  errors.value = {}
  editing.value = true
}
async function save() {
  busy.value = true
  errors.value = {}
  try {
    customer.value = (await api<CustomerDetail>(`/customers/${id.value}`, { method: 'PUT', body: { ...form } })).data
    editing.value = false
  } catch (e) {
    errors.value = toApiError(e).errors
  } finally {
    busy.value = false
  }
}
async function remove() {
  if (!confirm(t('customers.removeConfirm', { name: customer.value?.name }))) return
  await api(`/customers/${id.value}`, { method: 'DELETE' })
  await navigateTo('/garage/customers')
}

// Cars
const { data: garageCars } = await useAsyncData('customer-cars-all', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })
const linkable = computed(() => garageCars.value.filter((v) => !customer.value?.vehicles.some((c) => c.id === v.id)))
const pick = ref('')
async function link() {
  if (!pick.value) return
  customer.value = (await api<CustomerDetail>(`/customers/${id.value}/vehicles`, { method: 'POST', body: { vehicle_id: pick.value } })).data
  pick.value = ''
}
async function unlink(vehicleId: string) {
  customer.value = (await api<CustomerDetail>(`/customers/${id.value}/vehicles/${vehicleId}`, { method: 'DELETE' })).data
}

// History: estimates and parts orders, newest first.
const history = computed(() => {
  const h = customer.value?.history
  if (!h) return []
  return [
    ...h.estimates.map((e) => ({ kind: 'estimate' as const, key: `e-${e.id}`, at: e.created_at, to: `/garage/estimates/${e.id}`, number: e.number ?? '—', status: e.status, label: [e.vehicle_label, e.plate].filter(Boolean).join(' · '), extra: e.odometer_km ? t('customers.km', { n: e.odometer_km.toLocaleString('en') }) : '', total: e.approved_total ?? e.total })),
    ...h.orders.map((o) => ({ kind: 'order' as const, key: `o-${o.id}`, at: o.created_at, to: `/garage/orders/${o.id}`, number: o.number, status: o.status, label: o.vehicle ?? '', extra: o.supplier ?? '', total: o.total })),
  ].sort((a, b) => b.at.localeCompare(a.at))
})
const ids = { name: useId(), phone: useId(), email: useId(), notes: useId(), car: useId() }
</script>

<template>
  <div v-if="customer" class="space-y-5">
    <NuxtLink to="/garage/customers" class="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft class="size-4 rtl:-scale-x-100" />{{ $t('nav.customers') }}</NuxtLink>
    <PageHeader :title="customer.name">
      <template #description>
        <span class="flex flex-wrap gap-x-4 gap-y-1">
          <a v-if="customer.phone" :href="telHref" class="inline-flex items-center gap-1 hover:underline" dir="ltr"><Phone class="size-3.5" aria-hidden="true" />{{ customer.phone }}</a>
          <span v-if="customer.email" dir="ltr">{{ customer.email }}</span>
          <span>{{ $t('customers.since', { date: date(customer.created_at) }) }}</span>
        </span>
      </template>
      <template #actions>
        <NuxtLink :to="{ path: '/garage/estimates/new', query: { customer: customer.id } }" class="btn-primary"><Plus class="size-4" aria-hidden="true" />{{ $t('customers.newEstimate') }}</NuxtLink>
        <button v-if="!editing" type="button" class="btn-secondary" @click="startEdit">{{ $t('common.edit') }}</button>
      </template>
    </PageHeader>

    <div class="grid gap-3 sm:grid-cols-3">
      <StatTile :label="$t('customers.estimates')" :value="String(customer.estimate_count)" />
      <StatTile :label="$t('customers.approved')" :value="money(customer.approved_spend)" />
      <StatTile :label="$t('customers.lastVisit')" :value="customer.last_visit ? date(customer.last_visit) : '—'" />
    </div>

    <form v-if="editing" class="card grid gap-3 text-sm sm:grid-cols-3" @submit.prevent="save">
      <div>
        <label class="label" :for="ids.name">{{ $t('customers.name') }}</label>
        <input :id="ids.name" v-model="form.name" class="input" maxlength="100" required>
        <p v-if="errors.name" class="field-error">{{ errors.name[0] }}</p>
      </div>
      <div>
        <label class="label" :for="ids.phone">{{ $t('customers.phone') }}</label>
        <input :id="ids.phone" v-model="form.phone" class="input" maxlength="20" inputmode="tel" dir="ltr">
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
        <button type="submit" class="btn-primary" :disabled="busy">{{ $t('common.save') }}</button>
        <button type="button" class="btn-ghost" @click="editing = false">{{ $t('common.cancel') }}</button>
        <button type="button" class="btn-ghost ms-auto text-danger" @click="remove">{{ $t('customers.remove') }}</button>
      </div>
    </form>
    <section v-else-if="customer.notes" class="card text-sm">
      <h2 class="font-semibold">{{ $t('customers.notes') }}</h2>
      <p class="mt-1 whitespace-pre-line text-slate-700">{{ customer.notes }}</p>
    </section>

    <section class="card space-y-3 text-sm">
      <h2 class="flex items-center gap-2 font-semibold"><Car class="size-4 text-slate-500" aria-hidden="true" />{{ $t('customers.cars') }}</h2>
      <ul v-if="customer.vehicles.length" class="divide-y divide-slate-100">
        <li v-for="v in customer.vehicles" :key="v.id" class="flex flex-wrap items-center gap-x-3 py-2">
          <span class="font-medium">{{ v.title }}</span>
          <span v-if="v.nickname" class="text-slate-500">“{{ v.nickname }}”</span>
          <span v-if="v.plate" class="font-mono text-slate-600" dir="ltr">{{ v.plate }}</span>
          <span v-if="v.chassis_number" class="font-mono text-xs text-slate-500" dir="ltr">{{ v.chassis_number }}</span>
          <button type="button" class="btn-ghost ms-auto text-xs" :aria-label="$t('customers.unlinkCar', { car: v.title })" @click="unlink(v.id)"><X class="size-3.5" aria-hidden="true" />{{ $t('customers.unlink') }}</button>
        </li>
      </ul>
      <p v-else class="text-slate-500">{{ $t('customers.noCars') }}</p>
      <form v-if="linkable.length" class="flex flex-wrap items-end gap-2" @submit.prevent="link">
        <div>
          <label class="label" :for="ids.car">{{ $t('customers.linkCar') }}</label>
          <select :id="ids.car" v-model="pick" class="input w-auto">
            <option value="">{{ $t('customers.chooseCar') }}</option>
            <option v-for="v in linkable" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} · ${v.title}` : v.title }}</option>
          </select>
        </div>
        <button type="submit" class="btn-secondary" :disabled="!pick">{{ $t('customers.link') }}</button>
      </form>
      <p class="text-xs text-slate-500">{{ $t('customers.carsHelp') }} <NuxtLink to="/garage/vehicles" class="underline">{{ $t('customers.addCar') }}</NuxtLink></p>
    </section>

    <section class="card space-y-3 p-0 text-sm">
      <h2 class="px-5 pt-5 font-semibold">{{ $t('customers.history') }}</h2>
      <ul v-if="history.length" class="divide-y divide-slate-100">
        <li v-for="h in history" :key="h.key">
          <NuxtLink :to="h.to" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-slate-50">
            <component :is="h.kind === 'estimate' ? Calculator : ShoppingBag" class="size-4 text-slate-400" aria-hidden="true" />
            <span class="text-xs text-slate-500">{{ $t(h.kind === 'estimate' ? 'customers.kindEstimate' : 'customers.kindOrder') }}</span>
            <span class="font-mono font-medium" dir="ltr">{{ h.number }}</span>
            <StatusPill :status="h.status" :label="$t(h.kind === 'estimate' ? `estimate.status.${h.status}` : `order.statuses.${h.status}`)" />
            <span v-if="h.label">{{ h.label }}</span>
            <span v-if="h.extra" class="text-slate-500">· {{ h.extra }}</span>
            <span class="ms-auto tabular-nums" dir="ltr">{{ money(h.total) }}</span>
            <span class="w-24 text-end text-xs text-slate-500">{{ date(h.at) }}</span>
          </NuxtLink>
        </li>
      </ul>
      <p v-else class="px-5 pb-5 text-slate-500">{{ $t('customers.noHistory') }}</p>
    </section>
  </div>
</template>
