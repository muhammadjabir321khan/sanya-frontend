<script setup lang="ts">
import type { Order } from '~/types/api'
import { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, te, locale } = useI18n()
const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const invoice = useInvoice()

const { data: order, error, refresh } = await useAsyncData(`order-${route.params.id}`, async () => (await api<Order>(`/orders/${route.params.id}`)).data)
if (error.value || !order.value) throw createError({ statusCode: 404, statusMessage: t('order.empty'), fatal: true })
useSeoMeta({ title: () => order.value?.number ?? t('order.title'), robots: 'noindex' })

const canAct = computed(() => auth.can('orders.create'))
const busy = ref(false)
const message = ref('')
const cancelling = ref(false)
const reason = ref('')
const reasonId = useId()

// Poll while the order is moving so the handover code and driver status stay current.
let poll: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  poll = setInterval(() => {
    if (order.value && ['confirmed', 'processing', 'ready_for_pickup', 'dispatched', 'out_for_delivery', 'pending_confirmation'].includes(order.value.status)) refresh()
  }, 30000)
})
onBeforeUnmount(() => clearInterval(poll))

async function act(path: string, body?: Record<string, unknown>) {
  busy.value = true
  message.value = ''
  try {
    const res = await api<Order>(`/orders/${route.params.id}/${path}`, { method: 'POST', body })
    order.value = res.data
    cancelling.value = false
  } catch (e) {
    message.value = e instanceof ApiError ? (e.first('status') ?? e.message) : String(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="order" class="space-y-5">
    <div class="flex flex-wrap items-center gap-3">
      <NuxtLink to="/garage/orders" class="text-sm text-slate-500 hover:underline">← {{ $t('order.title') }}</NuxtLink>
    </div>
    <header class="flex flex-wrap items-start gap-3">
      <div class="flex-1">
        <h1 class="font-mono text-2xl font-semibold" dir="ltr">{{ order.number }}</h1>
        <p class="text-sm text-slate-600">
          {{ $t('order.placedOn', { date: formatDate(order.created_at, locale) }) }}
          <template v-if="order.placed_by"> · {{ $t('order.placedBy') }} {{ order.placed_by }}</template>
          <template v-if="order.approved_by"> · {{ $t('approval.approvedBy', { name: order.approved_by }) }}</template>
          <template v-if="order.rfq"> · <NuxtLink :to="`/garage/rfqs/${order.rfq.id}`" class="text-brand-600 hover:underline">{{ $t('order.fromRfq', { ref: order.rfq.reference }) }}</NuxtLink></template>
        </p>
      </div>
      <span class="rounded-full px-3 py-1 text-sm" :class="orderStatusClass(order.status)">{{ $t(`order.statuses.${order.status}`) }}</span>
    </header>

    <div v-if="order.handover_code" class="card flex flex-wrap items-center gap-4 border-brand-600 bg-brand-50">
      <div>
        <p class="text-sm font-medium text-brand-900">{{ $t('order.handoverCode') }}</p>
        <p class="font-mono text-4xl font-bold tracking-[0.3em] text-brand-900" dir="ltr">{{ order.handover_code }}</p>
      </div>
      <p class="flex-1 text-sm text-brand-900">{{ order.delivery_method === 'pickup' ? $t('order.handoverHelpPickup') : $t('order.handoverHelpDelivery') }}</p>
    </div>

    <p v-if="order.status === 'cancelled'" class="card border-danger/30 bg-danger-soft text-sm text-danger">
      {{ order.cancelled_by ? $t(`order.cancelledBy.${order.cancelled_by}`) : '' }}<template v-if="order.cancel_reason && order.cancelled_by !== 'system'">: {{ order.cancel_reason }}</template>
    </p>

    <OrderCardPayment v-if="order.card && order.card.status === 'awaiting'" :order="order" side="buyer" @updated="(o) => (order = o)" />

    <div class="grid gap-5 lg:grid-cols-3">
      <div class="space-y-5 lg:col-span-2">
        <OrderShipments :order="order" side="buyer" />
        <OrderLines :order="order" />
        <OrderCases :order="order" side="buyer" />
        <OrderReview :order="order" side="buyer" @changed="refresh()" />
        <OrderProgress :order="order" />
      </div>

      <aside class="space-y-5">
        <section class="card space-y-2 text-sm">
          <h2 class="font-semibold">{{ $t('order.supplier') }}</h2>
          <NuxtLink v-if="order.supplier" :to="`/suppliers/${order.supplier.slug}`" class="font-medium hover:underline">{{ order.supplier.name }}</NuxtLink>
          <MessageButton about="order" :id="order.id" :label="order.number" :to="order.supplier?.name" class="w-full" />
          <BuyAgainButton :order-id="order.id" />
          <p v-if="order.supplier?.phone"><a :href="`tel:${order.supplier.phone}`" class="text-brand-600 hover:underline" dir="ltr">{{ order.supplier.phone }}</a></p>
          <h2 class="pt-2 font-semibold">{{ order.delivery_method === 'pickup' ? $t('order.collectFrom') : $t('order.deliverTo') }}</h2>
          <p v-if="order.delivery_method === 'pickup'">{{ order.supplier?.address || (order.supplier?.area ? $t(`area.${order.supplier.area}`) : '—') }}</p>
          <p v-else>
            {{ order.delivery_address }}<br>
            <span class="text-slate-500">{{ [order.delivery_area ? (te(`area.${order.delivery_area}`) ? $t(`area.${order.delivery_area}`) : order.delivery_area) : null, order.delivery_emirate ? $t(`emirates.${order.delivery_emirate}`) : null].filter(Boolean).join(', ') }}</span>
          </p>
          <p v-if="order.contact_name || order.contact_phone" class="text-slate-600">{{ $t('order.contact') }}: {{ order.contact_name }} <span dir="ltr">{{ order.contact_phone }}</span></p>
          <p v-if="order.notes" class="whitespace-pre-line rounded bg-slate-50 p-2 text-slate-600">{{ order.notes }}</p>
        </section>

        <OrderCardPayment v-if="order.card && order.card.status !== 'awaiting'" :order="order" side="buyer" @updated="(o) => (order = o)" />
        <OrderPoCard :order="order" side="buyer" @updated="(o) => (order = o)" />
        <OrderVehicleCard :order="order" side="buyer" />
        <OrderDeliveryCard :order="order" />

        <section class="card space-y-3 text-sm">
          <button v-if="order.invoice" type="button" class="btn-primary w-full" :disabled="invoice.busy.value" @click="invoice.download(`/orders/${order.id}/invoice`, order.invoice.number)">
            {{ $t('order.invoice') }}
          </button>
          <p v-else-if="order.status !== 'cancelled'" class="text-slate-500">{{ $t('order.invoiceAfterDelivery') }}</p>

          <template v-if="canAct && order.can.complete">
            <button type="button" class="btn-primary w-full" :disabled="busy" @click="act('complete')">{{ $t('order.confirmReceipt') }}</button>
            <p class="text-xs text-slate-500">{{ $t('order.receiptHelp') }}</p>
          </template>

          <template v-if="canAct && order.can.report_problem">
            <NuxtLink :to="`/garage/cases/new?order=${order.id}`" class="btn-ghost flex w-full">{{ $t('cases.reportProblem') }}</NuxtLink>
            <p class="text-xs text-slate-500">{{ $t('cases.reportHelp') }}</p>
          </template>

          <template v-if="canAct && order.can.cancel">
            <button v-if="!cancelling" type="button" class="btn-ghost w-full text-danger" @click="cancelling = true">{{ $t('order.cancel') }}</button>
            <form v-else class="space-y-2" @submit.prevent="act('cancel', { reason: reason || undefined })">
              <label class="label" :for="reasonId">{{ $t('order.cancelReason') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
              <input :id="reasonId" v-model="reason" class="input" maxlength="300">
              <div class="flex gap-2">
                <button type="submit" class="btn-primary flex-1 bg-rose-600 hover:bg-rose-700" :disabled="busy">{{ $t('order.cancel') }}</button>
                <button type="button" class="btn-ghost" @click="cancelling = false">{{ $t('common.cancel') }}</button>
              </div>
            </form>
          </template>
          <p v-if="message" class="field-error" role="alert">{{ message }}</p>
        </section>
      </aside>
    </div>
  </div>
</template>
