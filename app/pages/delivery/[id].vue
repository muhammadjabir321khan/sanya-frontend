<script setup lang="ts">
import type { DeliveryJob } from '~/types/api'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, te, locale } = useI18n()
const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const base = `/deliveries/${route.params.id}`

const { data: job, error } = await useAsyncData(`delivery-${route.params.id}`, async () => (await api<DeliveryJob>(base)).data)
if (error.value || !job.value) throw createError({ statusCode: 404, statusMessage: t('delivery.empty'), fatal: true })
useSeoMeta({ title: () => job.value?.order.number ?? t('delivery.title'), robots: 'noindex' })

const canUpdate = computed(() => auth.can('deliveries.update'))
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const general = ref('')
const panel = ref<'decline' | 'fail' | null>(null)
const reason = ref('')
const driverId = ref('')
const drivers = ref<{ id: number; name: string }[]>([])
const pickupPhoto = ref<File | null>(null)
const deliveryPhoto = ref<File | null>(null)
const done = reactive({ otp: '', recipient_name: job.value.dropoff.contact_name ?? '', cash_collected: Number(job.value.order.cash_due) || null as number | null })
const ids = { driver: useId(), otp: useId(), recipient: useId(), cash: useId(), reason: useId(), pPhoto: useId(), dPhoto: useId() }

onMounted(async () => {
  if (job.value?.can.assign_driver) drivers.value = (await api<{ id: number; name: string }[]>('/deliveries/drivers')).data
})

async function act(path: string, body?: Record<string, unknown> | FormData) {
  busy.value = true
  errors.value = {}
  general.value = ''
  try {
    const res = await api<DeliveryJob>(`${base}/${path}`, { method: 'POST', body })
    job.value = res.data
    panel.value = null
    reason.value = ''
  } catch (e) {
    if (e instanceof ApiError) {
      errors.value = Object.fromEntries(Object.keys(e.errors ?? {}).map((k) => [k, e.first(k) ?? '']))
      if (!Object.keys(errors.value).length) general.value = e.message
    } else {
      general.value = String(e)
    }
  } finally {
    busy.value = false
  }
}

function pickup() {
  const fd = new FormData()
  if (pickupPhoto.value) fd.append('photo', pickupPhoto.value)
  act('pickup', fd)
}
function deliver() {
  const fd = new FormData()
  fd.append('otp', done.otp)
  fd.append('recipient_name', done.recipient_name)
  if (done.cash_collected) fd.append('cash_collected', String(done.cash_collected))
  if (deliveryPhoto.value) fd.append('photo', deliveryPhoto.value)
  act('deliver', fd)
}
const fileOf = (e: Event) => (e.target as HTMLInputElement).files?.[0] ?? null
const firstError = computed(() => general.value || Object.values(errors.value).find(Boolean) || '')
const mapLink = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
const areaLabel = (a: string | null) => (a ? (te(`area.${a}`) ? t(`area.${a}`) : a) : '')
</script>

<template>
  <div v-if="job" class="mx-auto max-w-2xl space-y-4">
    <NuxtLink to="/delivery" class="text-sm text-slate-500 hover:underline">← {{ $t('delivery.title') }}</NuxtLink>
    <header class="flex flex-wrap items-center gap-2">
      <h1 class="font-mono text-xl font-semibold" dir="ltr">{{ job.order.number }}</h1>
      <span v-if="job.shipment" class="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{{ $t('ship.number', { n: job.shipment.number }) }}</span>
      <span class="rounded-full px-2 py-0.5 text-xs" :class="deliveryStatusClass(job.status)">{{ $t(`delivery.statuses.${job.status}`) }}</span>
      <span class="ms-auto text-sm text-slate-500">{{ job.company ?? '' }}<template v-if="job.driver"> · {{ job.driver.name }}</template></span>
    </header>

    <p class="card text-center text-lg" :class="Number(job.order.cash_due) > 0 && job.status !== 'delivered' ? 'border-warning/30 bg-warning-soft font-semibold text-warning' : 'text-slate-600'">
      {{ Number(job.order.cash_due) > 0 && job.status !== 'delivered' ? $t('delivery.cashDue', { amount: formatMoney(job.order.cash_due, locale) }) : $t('delivery.noCash') }}
    </p>

    <section class="card space-y-1 text-sm">
      <h2 class="text-xs font-medium uppercase text-slate-500">{{ $t('delivery.pickup') }}</h2>
      <p class="font-medium">{{ job.pickup.name }}</p>
      <p v-if="job.pickup.address || job.pickup.area">
        <a :href="mapLink([job.pickup.name, job.pickup.address, areaLabel(job.pickup.area)].filter(Boolean).join(', '))" target="_blank" rel="noopener" class="text-brand-600 hover:underline">
          {{ [job.pickup.address, areaLabel(job.pickup.area)].filter(Boolean).join(', ') }}
        </a>
      </p>
      <a v-if="job.pickup.phone" :href="`tel:${job.pickup.phone}`" class="btn-ghost" dir="ltr">📞 {{ job.pickup.phone }}</a>
    </section>

    <section class="card space-y-1 text-sm">
      <h2 class="text-xs font-medium uppercase text-slate-500">{{ $t('delivery.dropoff') }}</h2>
      <p class="font-medium">{{ job.dropoff.name }}</p>
      <p v-if="job.dropoff.contact_name">{{ job.dropoff.contact_name }}</p>
      <p v-if="job.dropoff.address">
        <a :href="mapLink([job.dropoff.address, areaLabel(job.dropoff.area), job.dropoff.emirate ? $t(`emirates.${job.dropoff.emirate}`) : ''].filter(Boolean).join(', '))" target="_blank" rel="noopener" class="text-brand-600 hover:underline">
          {{ job.dropoff.address }}<template v-if="job.dropoff.area">, {{ areaLabel(job.dropoff.area) }}</template><template v-if="job.dropoff.emirate">, {{ $t(`emirates.${job.dropoff.emirate}`) }}</template>
        </a>
      </p>
      <a v-if="job.dropoff.contact_phone" :href="`tel:${job.dropoff.contact_phone}`" class="btn-ghost" dir="ltr">📞 {{ job.dropoff.contact_phone }}</a>
      <p v-if="job.order.notes" class="whitespace-pre-line rounded bg-slate-50 p-2 text-slate-600">{{ job.order.notes }}</p>
    </section>

    <section v-if="job.items?.length" class="card text-sm">
      <h2 class="mb-1 text-xs font-medium uppercase text-slate-500">{{ $t('delivery.items') }}</h2>
      <ul class="divide-y divide-slate-100">
        <li v-for="(i, n) in job.items" :key="n" class="flex justify-between py-1.5">
          <span>{{ i.part_name }} <span v-if="i.part_number" class="font-mono text-xs text-slate-500" dir="ltr">{{ i.part_number }}</span></span>
          <span class="tabular-nums">× {{ i.quantity }}</span>
        </li>
      </ul>
    </section>

    <!-- Actions -->
    <section v-if="canUpdate" class="card space-y-4">
      <form v-if="job.can.assign_driver" class="flex flex-wrap items-end gap-2" @submit.prevent="act('accept', { driver_id: Number(driverId) })">
        <div class="flex-1">
          <label class="label" :for="ids.driver">{{ $t('delivery.assignDriver') }}</label>
          <select :id="ids.driver" v-model="driverId" class="input">
            <option value="" disabled>—</option>
            <option v-for="d in drivers" :key="d.id" :value="String(d.id)">{{ d.name }}</option>
          </select>
        </div>
        <button type="submit" class="btn-primary" :disabled="busy || !driverId">{{ $t('delivery.accept') }}</button>
      </form>

      <button v-if="job.can.accept" type="button" class="btn-primary w-full" :disabled="busy" @click="act('accept')">{{ $t('delivery.accept') }}</button>

      <div v-if="job.can.pickup" class="space-y-2">
        <label class="label" :for="ids.pPhoto">{{ $t('delivery.pickupPhoto') }}</label>
        <input :id="ids.pPhoto" type="file" accept="image/*" capture="environment" class="block w-full text-sm" @change="pickupPhoto = fileOf($event)">
        <button type="button" class="btn-primary w-full" :disabled="busy" @click="pickup">{{ $t('delivery.confirmPickup') }}</button>
      </div>

      <button v-if="job.can.start" type="button" class="btn-primary w-full" :disabled="busy" @click="act('start')">{{ $t('delivery.start') }}</button>

      <form v-if="job.can.deliver" class="space-y-3 border-t border-slate-100 pt-3" @submit.prevent="deliver">
        <div>
          <label class="label" :for="ids.otp">{{ $t('delivery.otp') }}</label>
          <input :id="ids.otp" v-model="done.otp" class="input font-mono text-2xl tracking-[0.4em]" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off" required>
          <p v-if="errors.otp" class="field-error">{{ errors.otp }}</p>
        </div>
        <div>
          <label class="label" :for="ids.recipient">{{ $t('delivery.recipient') }}</label>
          <input :id="ids.recipient" v-model="done.recipient_name" class="input" maxlength="100" required>
        </div>
        <div v-if="job.order.payment_method === 'cod'">
          <label class="label" :for="ids.cash">{{ $t('delivery.cash') }}</label>
          <input :id="ids.cash" v-model.number="done.cash_collected" type="number" step="0.01" min="0" class="input" dir="ltr">
          <p v-if="errors.cash_collected" class="field-error">{{ errors.cash_collected }}</p>
        </div>
        <div>
          <label class="label" :for="ids.dPhoto">{{ $t('delivery.deliveryPhoto') }}</label>
          <input :id="ids.dPhoto" type="file" accept="image/*" capture="environment" class="block w-full text-sm" @change="deliveryPhoto = fileOf($event)">
        </div>
        <button type="submit" class="btn-primary w-full" :disabled="busy || done.otp.length < 6 || !done.recipient_name">{{ $t('delivery.deliver') }}</button>
      </form>

      <div class="flex flex-wrap gap-2">
        <button v-if="job.can.decline && panel !== 'decline'" type="button" class="btn-ghost text-danger" @click="panel = 'decline'">{{ $t('delivery.decline') }}</button>
        <button v-if="job.can.deliver && panel !== 'fail'" type="button" class="btn-ghost text-danger" @click="panel = 'fail'">{{ $t('delivery.fail') }}</button>
      </div>
      <form v-if="panel" class="space-y-2" @submit.prevent="act(panel, { reason: reason || undefined })">
        <label class="label" :for="ids.reason">{{ panel === 'fail' ? $t('delivery.failReason') : $t('delivery.declineReason') }}</label>
        <input :id="ids.reason" v-model="reason" class="input" maxlength="300" :required="panel === 'fail'">
        <div class="flex gap-2">
          <button type="submit" class="btn-primary bg-rose-600 hover:bg-rose-700" :disabled="busy || (panel === 'fail' && reason.trim().length < 3)">
            {{ panel === 'fail' ? $t('delivery.fail') : $t('delivery.decline') }}
          </button>
          <button type="button" class="btn-ghost" @click="panel = null">{{ $t('common.cancel') }}</button>
        </div>
      </form>

      <p v-if="firstError" class="field-error" role="alert">{{ firstError }}</p>
    </section>

    <section v-if="job.status === 'delivered' || job.proofs.length" class="card space-y-2 text-sm">
      <p v-if="job.recipient_name">{{ $t('order.receivedBy', { name: job.recipient_name }) }} · {{ formatDate(job.delivered_at, locale) }}</p>
      <p v-if="job.cash_collected" dir="ltr">{{ formatMoney(job.cash_collected, locale) }}</p>
      <div class="flex flex-wrap gap-2">
        <a v-for="p in job.proofs" :key="p.id" :href="p.url" target="_blank" rel="noopener"><img :src="p.thumb_url" :alt="$t('order.proofs')" class="size-20 rounded object-cover"></a>
      </div>
    </section>
    <p v-if="job.status === 'failed' && job.failure_reason" class="card text-sm text-danger">{{ job.failure_reason }}</p>
  </div>
</template>
