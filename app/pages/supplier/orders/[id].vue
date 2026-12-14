<script setup lang="ts">
import type { Carriers, Order, PaymentMethod } from '~/types/api'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, te, locale } = useI18n()
const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const invoice = useInvoice()
const base = `/supplier/orders/${route.params.id}`

const { data: order, error, refresh } = await useAsyncData(`supplier-order-${route.params.id}`, async () => (await api<Order>(base)).data)
if (error.value || !order.value) throw createError({ statusCode: 404, statusMessage: t('order.empty'), fatal: true })
useSeoMeta({ title: () => order.value?.number ?? t('order.title'), robots: 'noindex' })

const manage = computed(() => auth.can('orders.manage'))
const busy = ref(false)
const errors = ref<Record<string, string>>({})
const general = ref('')
const panel = ref<'reject' | 'cancel' | 'payment' | null>(null)

const carriers = ref<Carriers | null>(null)
const carrierMode = ref<'driver' | 'company'>('driver')
const carrierId = ref<string>('')
async function loadCarriers() {
  if (carriers.value || !manage.value) return
  carriers.value = (await api<Carriers>('/supplier/orders/carriers')).data
  if (!carriers.value.drivers.length && carriers.value.companies.length) carrierMode.value = 'company'
}
watch(() => order.value?.can.assign_delivery, (v) => v && loadCarriers().catch(() => {}), { immediate: true })

const otp = ref('')
const cash = ref<number | null>(null)
const reason = ref('')
const fitChecked = ref(false)
const needsFit = computed(() => !!order.value?.vehicle?.vin)
function doesNotFit() {
  reason.value = t('fit.doesNotFitReason', { vin: order.value?.vehicle?.vin ?? '' })
  panel.value = 'reject'
}
const payment = reactive({ amount: null as number | null, method: 'supplier_direct' as PaymentMethod, reference: '', notes: '' })
const outstanding = computed(() => Math.max(0, Number(order.value?.total ?? 0) - Number(order.value?.amount_paid ?? 0)))
const ids = { otp: useId(), cash: useId(), reason: useId(), amount: useId(), ref: useId(), method: useId(), carrier: useId() }

async function act(path: string, body?: Record<string, unknown>) {
  busy.value = true
  errors.value = {}
  general.value = ''
  try {
    const res = await api<Order>(`${base}/${path}`, { method: 'POST', body })
    order.value = res.data
    panel.value = null
    otp.value = ''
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

function assign() {
  act('delivery', carrierMode.value === 'driver' ? { driver_id: Number(carrierId.value) } : { delivery_company_id: carrierId.value })
}
function openPayment() {
  payment.amount = outstanding.value
  payment.method = order.value?.payment_method ?? 'supplier_direct'
  panel.value = 'payment'
}
const firstError = computed(() => general.value || Object.values(errors.value).find(Boolean) || '')
</script>

<template>
  <div v-if="order" class="space-y-5">
    <NuxtLink to="/supplier/orders" class="text-sm text-slate-500 hover:underline">← {{ $t('order.title') }}</NuxtLink>
    <header class="flex flex-wrap items-start gap-3">
      <div class="flex-1">
        <h1 class="font-mono text-2xl font-semibold" dir="ltr">{{ order.number }}</h1>
        <p class="text-sm text-slate-600">
          {{ $t('order.placedOn', { date: formatDate(order.created_at, locale) }) }}
          <template v-if="order.rfq"> · {{ $t('order.fromRfq', { ref: order.rfq.reference }) }}</template>
        </p>
      </div>
      <span class="rounded-full px-3 py-1 text-sm" :class="orderStatusClass(order.status)">{{ $t(`order.statuses.${order.status}`) }}</span>
    </header>

    <p v-if="order.status === 'cancelled'" class="card border-danger/30 bg-danger-soft text-sm text-danger">
      {{ order.cancelled_by ? $t(`order.cancelledBy.${order.cancelled_by}`) : '' }}<template v-if="order.cancel_reason">: {{ order.cancel_reason }}</template>
    </p>

    <OrderCardPayment v-if="order.card" :order="order" side="supplier" />

    <!-- Next step for the supplier -->
    <section v-if="manage && order.status !== 'cancelled'" class="card space-y-3">
      <div v-if="order.can.confirm" class="space-y-3">
        <div v-if="needsFit" class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <p class="text-slate-700">{{ $t('fit.checkIntro', { vin: order.vehicle?.vin }) }}</p>
          <label class="mt-2 flex cursor-pointer items-start gap-2 font-medium text-slate-900">
            <input v-model="fitChecked" type="checkbox" class="mt-1">
            <span>{{ $t('fit.checkbox') }}</span>
          </label>
          <p v-if="errors.fit_confirmed" class="field-error mt-1">{{ errors.fit_confirmed }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-primary" :disabled="busy || (needsFit && !fitChecked)" @click="act('confirm', needsFit ? { fit_confirmed: true } : undefined)">{{ order.card?.status === 'authorised' ? $t('card.confirmAndCharge') : $t('order.s.confirm') }}</button>
          <button v-if="needsFit" type="button" class="btn-ghost text-danger" @click="doesNotFit">{{ $t('fit.doesNotFit') }}</button>
          <button type="button" class="btn-ghost text-danger" @click="panel = 'reject'">{{ $t('order.s.reject') }}</button>
        </div>
      </div>
      <div v-else-if="order.can.process || order.can.ready" class="flex flex-wrap gap-2">
        <button v-if="order.can.process" type="button" class="btn-ghost" :disabled="busy" @click="act('status', { status: 'processing' })">{{ $t('order.s.processing') }}</button>
        <button v-if="order.can.ready" type="button" class="btn-primary" :disabled="busy" @click="act('status', { status: 'ready_for_pickup' })">
          {{ order.delivery_method === 'pickup' ? $t('order.s.readyPickup') : $t('order.s.ready') }}
        </button>
      </div>

      <form v-if="order.can.handover" class="space-y-2" @submit.prevent="act('handover', { otp, cash_collected: cash || undefined })">
        <h2 class="font-semibold">{{ $t('order.s.handoverTitle') }}</h2>
        <p class="text-sm text-slate-600">{{ $t('order.s.handoverHelp') }}</p>
        <div class="flex flex-wrap items-end gap-2">
          <div>
            <label class="label" :for="ids.otp">{{ $t('order.s.otp') }}</label>
            <input :id="ids.otp" v-model="otp" class="input w-36 font-mono tracking-widest" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off">
          </div>
          <div v-if="order.payment_method === 'cod' && outstanding > 0">
            <label class="label" :for="ids.cash">{{ $t('order.s.cashCollected') }}</label>
            <input :id="ids.cash" v-model.number="cash" type="number" step="0.01" min="0" class="input w-36" dir="ltr" :placeholder="outstanding.toFixed(2)">
          </div>
          <button type="submit" class="btn-primary" :disabled="busy || otp.length < 6">{{ $t('order.s.handover') }}</button>
        </div>
      </form>

      <div v-if="order.can.assign_delivery && carriers" class="space-y-2">
        <h2 class="font-semibold">{{ $t('order.s.arrange') }}</h2>
        <div class="flex flex-wrap gap-2 text-sm">
          <label class="flex items-center gap-1"><input v-model="carrierMode" type="radio" value="driver" @change="carrierId = ''"> {{ $t('order.s.ownDriver') }}</label>
          <label v-if="carriers.companies.length" class="flex items-center gap-1"><input v-model="carrierMode" type="radio" value="company" @change="carrierId = ''"> {{ $t('order.s.courier') }}</label>
        </div>
        <p v-if="carrierMode === 'driver' && !carriers.drivers.length" class="text-sm text-slate-600">
          {{ $t('order.s.noDrivers') }} <NuxtLink to="/settings/team" class="text-brand-600 hover:underline">{{ $t('nav.team') }}</NuxtLink>
        </p>
        <div v-else class="flex flex-wrap gap-2">
          <label class="sr-only" :for="ids.carrier">{{ carrierMode === 'driver' ? $t('order.s.chooseDriver') : $t('order.s.chooseCourier') }}</label>
          <select :id="ids.carrier" v-model="carrierId" class="input max-w-xs">
            <option value="" disabled>{{ carrierMode === 'driver' ? $t('order.s.chooseDriver') : $t('order.s.chooseCourier') }}</option>
            <template v-if="carrierMode === 'driver'"><option v-for="d in carriers.drivers" :key="d.id" :value="String(d.id)">{{ d.name }}</option></template>
            <template v-else><option v-for="c in carriers.companies" :key="c.id" :value="c.id">{{ c.name }}</option></template>
          </select>
          <button type="button" class="btn-primary" :disabled="busy || !carrierId" @click="assign">{{ order.delivery ? $t('order.s.reassign') : $t('order.s.assign') }}</button>
        </div>
      </div>

      <form v-if="panel === 'reject' || panel === 'cancel'" class="space-y-2" @submit.prevent="act(panel === 'reject' ? 'reject' : 'cancel', { reason })">
        <label class="label" :for="ids.reason">{{ panel === 'reject' ? $t('order.s.rejectReason') : $t('order.s.cancelReason') }}</label>
        <input :id="ids.reason" v-model="reason" class="input" maxlength="300" required minlength="3">
        <div class="flex gap-2">
          <button type="submit" class="btn-primary bg-rose-600 hover:bg-rose-700" :disabled="busy || reason.trim().length < 3">{{ panel === 'reject' ? $t('order.s.reject') : $t('order.s.cancelOrder') }}</button>
          <button type="button" class="btn-ghost" @click="panel = null">{{ $t('common.cancel') }}</button>
        </div>
      </form>

      <p v-if="firstError" class="field-error" role="alert">{{ firstError }}</p>
    </section>

    <div class="grid gap-5 lg:grid-cols-3">
      <div class="space-y-5 lg:col-span-2">
        <OrderCases :order="order" side="supplier" />
        <OrderShipments :order="order" side="supplier" @updated="order = $event" />
        <OrderLines :order="order" />
        <OrderReview :order="order" side="supplier" @changed="refresh()" />
        <OrderProgress :order="order" />
      </div>

      <aside class="space-y-5">
        <section class="card space-y-2 text-sm">
          <h2 class="font-semibold">{{ $t('order.buyer') }}</h2>
          <p class="font-medium">{{ order.buyer?.name }}</p>
          <MessageButton about="order" :id="order.id" side="supplier" :label="order.number" :to="order.buyer?.name" class="w-full" />
          <p v-if="order.buyer?.phone"><a :href="`tel:${order.buyer.phone}`" class="text-brand-600 hover:underline" dir="ltr">{{ order.buyer.phone }}</a></p>
          <h2 class="pt-2 font-semibold">{{ order.delivery_method === 'pickup' ? $t('order.deliveryMethods.pickup') : $t('order.deliverTo') }}</h2>
          <p v-if="order.delivery_method === 'delivery'">
            {{ order.delivery_address }}<br>
            <span class="text-slate-500">{{ [order.delivery_area ? (te(`area.${order.delivery_area}`) ? $t(`area.${order.delivery_area}`) : order.delivery_area) : null, order.delivery_emirate ? $t(`emirates.${order.delivery_emirate}`) : null].filter(Boolean).join(', ') }}</span>
          </p>
          <p v-if="order.contact_name || order.contact_phone" class="text-slate-600">{{ $t('order.contact') }}: {{ order.contact_name }} <span dir="ltr">{{ order.contact_phone }}</span></p>
          <p v-if="order.notes" class="whitespace-pre-line rounded bg-slate-50 p-2 text-slate-600">{{ order.notes }}</p>
        </section>

        <OrderPoCard :order="order" side="supplier" />
        <OrderVehicleCard :order="order" side="supplier" />
        <OrderDeliveryCard :order="order" />

        <section class="card space-y-3 text-sm">
          <button v-if="order.invoice" type="button" class="btn-primary w-full" :disabled="invoice.busy.value" @click="invoice.download(`${base}/invoice`, order.invoice.number)">
            {{ $t('order.invoice') }}
          </button>
          <p v-else-if="order.status !== 'cancelled'" class="text-slate-500">{{ $t('order.invoiceAfterDelivery') }}</p>

          <template v-if="manage && order.can.record_payment">
            <button v-if="panel !== 'payment'" type="button" class="btn-ghost w-full" @click="openPayment">{{ $t('order.s.recordPayment') }}</button>
            <form v-else class="space-y-2" @submit.prevent="act('payments', { ...payment, reference: payment.reference || undefined, notes: payment.notes || undefined })">
              <div>
                <label class="label" :for="ids.amount">{{ $t('order.s.amount') }}</label>
                <input :id="ids.amount" v-model.number="payment.amount" type="number" step="0.01" min="0.01" :max="outstanding" class="input" dir="ltr" required>
              </div>
              <div>
                <label class="label" :for="ids.method">{{ $t('order.s.method') }}</label>
                <select :id="ids.method" v-model="payment.method" class="input">
                  <option value="supplier_direct">{{ $t('order.paymentMethods.supplier_direct') }}</option>
                  <option value="cod">{{ $t('order.paymentMethods.cod') }}</option>
                </select>
              </div>
              <div>
                <label class="label" :for="ids.ref">{{ $t('order.s.reference') }}</label>
                <input :id="ids.ref" v-model="payment.reference" class="input" maxlength="120" :placeholder="$t('order.s.referencePlaceholder')">
              </div>
              <div class="flex gap-2">
                <button type="submit" class="btn-primary flex-1" :disabled="busy || !payment.amount">{{ $t('order.s.recordPayment') }}</button>
                <button type="button" class="btn-ghost" @click="panel = null">{{ $t('common.cancel') }}</button>
              </div>
            </form>
          </template>

          <button v-if="manage && order.can.cancel && panel !== 'cancel'" type="button" class="btn-ghost w-full text-danger" @click="panel = 'cancel'">{{ $t('order.s.cancelOrder') }}</button>
        </section>
      </aside>
    </div>
  </div>
</template>
