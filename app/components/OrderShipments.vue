<script setup lang="ts">
import { PackageOpen, Truck } from 'lucide-vue-next'
import type { Carriers, Order, Shipment } from '~/types/api'
import { ApiError } from '~/utils/api-error'

/*
 * Multiple shipments (roadmap B3). The supplier sends part of an order ahead of the rest; each
 * shipment has its own handover code and, for delivered orders, its own driver. The buyer sees
 * every shipment with its code and what is still to come with the rest of the order.
 */
const props = defineProps<{ order: Order; side: 'buyer' | 'supplier' }>()
const emit = defineEmits<{ updated: [order: Order] }>()
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()

const shipments = computed(() => props.order.shipments ?? [])
const manage = computed(() => props.side === 'supplier' && auth.can('orders.manage'))
const finished = computed(() => ['delivered', 'completed', 'cancelled', 'return_requested', 'disputed'].includes(props.order.status))
const live = computed(() => shipments.value.filter((s) => s.status !== 'cancelled'))
/** Units still with the order itself (not in a shipment sent ahead). */
const rest = computed(() => (props.order.items ?? [])
  .map((i) => ({ id: i.id, name: i.part_name, quantity: i.quantity - (i.shipped_quantity ?? 0) }))
  .filter((i) => i.quantity > 0))
const show = computed(() => shipments.value.length > 0 || (manage.value && props.order.can.ship_part))

// ── Supplier: send part now ───────────────────────────────────────────
const composing = ref(false)
const picks = reactive<Record<number, number>>({})
const note = ref('')
function startComposing() {
  for (const r of rest.value) picks[r.id] = 0
  note.value = ''
  composing.value = true
}
const picked = computed(() => Object.values(picks).reduce((a, b) => a + (Number(b) || 0), 0))

const busy = ref('')
const failure = ref('')
async function call(key: string, path: string, method: 'POST' | 'DELETE', body?: object) {
  busy.value = key
  failure.value = ''
  try {
    const res = await api<Order>(`/supplier/orders/${props.order.id}/shipments${path}`, { method, body })
    emit('updated', res.data)
    return true
  } catch (e) {
    failure.value = e instanceof ApiError ? (Object.values(e.errors ?? {})[0]?.[0] ?? e.message) : String(e)
    return false
  } finally {
    busy.value = ''
  }
}
async function create() {
  const lines = Object.entries(picks).filter(([, q]) => Number(q) > 0).map(([id, q]) => ({ order_item_id: Number(id), quantity: Number(q) }))
  if (await call('create', '', 'POST', { lines, note: note.value.trim() || null })) composing.value = false
}

// Counter handover and delivery for one shipment.
const otp = reactive<Record<string, string>>({})
const cash = reactive<Record<string, number | null>>({})
const handover = (s: Shipment) => call(`handover-${s.id}`, `/${s.id}/handover`, 'POST', { otp: otp[s.id] ?? '', cash_collected: cash[s.id] || undefined })
  .then((ok) => ok && (otp[s.id] = ''))
const cancel = (s: Shipment) => confirm(t('ship.confirmCancel', { n: s.number })) && call(`cancel-${s.id}`, `/${s.id}`, 'DELETE')

const carriers = ref<Carriers | null>(null)
const carrierChoice = reactive<Record<string, string>>({})
watch(() => manage.value && shipments.value.some((s) => s.can?.assign_delivery), async (need) => {
  if (need && !carriers.value) carriers.value = (await api<Carriers>('/supplier/orders/carriers').catch(() => null))?.data ?? null
}, { immediate: true })
function assign(s: Shipment) {
  const [kind, id] = (carrierChoice[s.id] ?? '').split(':')
  if (!id) return
  call(`assign-${s.id}`, `/${s.id}/delivery`, 'POST', kind === 'driver' ? { driver_id: Number(id) } : { delivery_company_id: id })
}

const statusLabel = (s: Shipment) => t(`ship.status.${s.status === 'ready' ? (props.order.delivery_method === 'pickup' ? 'ready_pickup' : 'ready_delivery') : s.status}`)
const ids = { note: useId() }
</script>

<template>
  <section v-if="show" class="card space-y-4 text-sm">
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="flex-1 font-semibold">{{ $t('ship.title') }}</h2>
      <button v-if="manage && order.can.ship_part && !composing" type="button" class="btn-secondary" @click="startComposing">
        <PackageOpen class="size-4" aria-hidden="true" />{{ $t('ship.sendPart') }}
      </button>
    </div>
    <p v-if="manage && !shipments.length && !composing" class="text-slate-600">{{ $t('ship.intro') }}</p>

    <!-- Supplier: choose what goes now -->
    <form v-if="composing" class="space-y-3 rounded-xl border border-slate-200 p-4" @submit.prevent="create">
      <p class="text-slate-600">{{ $t('ship.chooseHelp') }}</p>
      <div v-for="r in rest" :key="r.id" class="flex items-center gap-3">
        <label :for="`ship-${r.id}`" class="flex-1">{{ r.name }} <span class="text-slate-500">({{ $t('ship.left', { n: r.quantity }) }})</span></label>
        <input :id="`ship-${r.id}`" v-model.number="picks[r.id]" type="number" min="0" :max="r.quantity" class="input w-24 text-end" dir="ltr" :aria-label="$t('ship.qtyFor', { name: r.name })">
      </div>
      <div>
        <label class="label" :for="ids.note">{{ $t('ship.note') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input :id="ids.note" v-model="note" class="input" maxlength="300" :placeholder="$t('ship.notePlaceholder')">
      </div>
      <div class="flex gap-2">
        <button type="submit" class="btn-primary" :disabled="busy === 'create' || !picked">{{ $t('ship.create') }}</button>
        <button type="button" class="btn-ghost" @click="composing = false">{{ $t('common.cancel') }}</button>
      </div>
    </form>

    <!-- Each shipment -->
    <article v-for="s in shipments" :key="s.id" class="space-y-2 rounded-xl border border-slate-200 p-4" :class="s.status === 'cancelled' ? 'opacity-60' : ''">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="font-semibold">{{ $t('ship.number', { n: s.number }) }}</h3>
        <StatusPill :status="s.status" :label="statusLabel(s)" />
        <span class="ms-auto text-xs text-slate-500">{{ formatDate(s.delivered_at ?? s.created_at, locale) }}</span>
      </div>
      <ul class="text-slate-700">
        <li v-for="i in s.items" :key="i.order_item_id">{{ i.quantity }} × {{ i.part_name }}</li>
      </ul>
      <p v-if="s.note" class="text-slate-600">“{{ s.note }}”</p>

      <p v-if="s.handover_code" class="rounded-lg bg-brand-50 p-3">
        {{ order.delivery_method === 'pickup' ? $t('ship.codeCounter') : $t('ship.codeDriver') }}
        <span class="ms-1 font-mono text-lg font-semibold tracking-widest" dir="ltr">{{ s.handover_code }}</span>
      </p>
      <p v-if="s.delivery" class="flex items-center gap-1.5 text-slate-600">
        <Truck class="size-4" aria-hidden="true" />
        {{ s.delivery.company ?? $t('order.ownDriver') }}<template v-if="s.delivery.driver"> · {{ s.delivery.driver.name }}</template>
        · {{ $t(`delivery.statuses.${s.delivery.status}`) }}
      </p>
      <p v-if="s.recipient_name">{{ $t('order.receivedBy', { name: s.recipient_name }) }}</p>

      <!-- Supplier actions -->
      <template v-if="manage && s.can">
        <form v-if="s.can.handover" class="flex flex-wrap items-end gap-2" @submit.prevent="handover(s)">
          <div>
            <label class="label" :for="`otp-${s.id}`">{{ $t('ship.otpFor', { n: s.number }) }}</label>
            <input :id="`otp-${s.id}`" v-model="otp[s.id]" class="input w-36 font-mono tracking-widest" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off">
          </div>
          <div v-if="order.payment_method === 'cod'">
            <label class="label" :for="`cash-${s.id}`">{{ $t('ship.cash') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <input :id="`cash-${s.id}`" v-model.number="cash[s.id]" type="number" step="0.01" min="0" class="input w-32" dir="ltr">
          </div>
          <button type="submit" class="btn-primary" :disabled="busy === `handover-${s.id}` || (otp[s.id] ?? '').length < 6">{{ $t('ship.handover') }}</button>
        </form>
        <div v-if="s.can.assign_delivery && carriers" class="flex flex-wrap items-end gap-2">
          <div>
            <label class="label" :for="`carrier-${s.id}`">{{ $t('ship.carrierFor', { n: s.number }) }}</label>
            <select :id="`carrier-${s.id}`" v-model="carrierChoice[s.id]" class="input max-w-xs">
              <option :value="undefined" disabled>{{ $t('order.s.chooseDriver') }}</option>
              <optgroup :label="$t('order.s.ownDriver')"><option v-for="d in carriers.drivers" :key="d.id" :value="`driver:${d.id}`">{{ d.name }}</option></optgroup>
              <optgroup v-if="carriers.companies.length" :label="$t('order.s.courier')"><option v-for="c in carriers.companies" :key="c.id" :value="`company:${c.id}`">{{ c.name }}</option></optgroup>
            </select>
          </div>
          <button type="button" class="btn-primary" :disabled="busy === `assign-${s.id}` || !carrierChoice[s.id]" @click="assign(s)">{{ s.delivery ? $t('order.s.reassign') : $t('order.s.assign') }}</button>
        </div>
        <button v-if="s.can.cancel" type="button" class="text-sm text-danger hover:underline" :disabled="busy === `cancel-${s.id}`" @click="cancel(s)">{{ $t('ship.cancel') }}</button>
      </template>
    </article>

    <!-- What is still to come with the rest of the order -->
    <div v-if="live.length && rest.length && !finished" class="rounded-xl bg-slate-50 p-4">
      <h3 class="font-semibold">{{ side === 'buyer' ? $t('ship.stillToCome') : $t('ship.restOfOrder') }}</h3>
      <ul class="mt-1 text-slate-700">
        <li v-for="r in rest" :key="r.id">{{ r.quantity }} × {{ r.name }}</li>
      </ul>
      <p class="mt-1 text-xs text-slate-500">{{ $t('ship.restHelp') }}</p>
    </div>

    <p v-if="failure" class="field-error" role="alert">{{ failure }}</p>
  </section>
</template>
