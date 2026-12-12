<script setup lang="ts">
/**
 * Price negotiation on one quotation (roadmap A2). Buyer: make or withdraw an offer (one total, or a
 * price per part). Supplier: accept or decline the open offer, or send a revised quotation instead.
 * Emits `done` with the API response data so the page can refresh.
 */
import { HandCoins } from 'lucide-vue-next'
import type { CounterOffer, Quotation } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

const props = defineProps<{
  quotation: Quotation
  side: 'buyer' | 'supplier'
  /** API path of the quotation: buyer `/rfqs/{rfq}/quotations/{q}`, supplier `/supplier/rfqs/{rfq}/quotation`. */
  base: string
  canAct: boolean
  itemName: (rfqItemId: number) => string
}>()
const emit = defineEmits<{ done: [data: unknown] }>()
const { t, locale } = useI18n()
const api = useApi()
const uid = useId()

const offers = computed(() => props.quotation.counter_offers ?? [])
const open = computed<CounterOffer | null>(() => offers.value.find((o) => o.status === 'open') ?? null)
const live = computed(() => props.quotation.status === 'submitted' || props.quotation.status === 'revised')
const roundsLeft = computed(() => props.quotation.counter_rounds_left ?? 0)
const canOffer = computed(() => props.side === 'buyer' && props.canAct && live.value && !open.value && roundsLeft.value > 0)

const composing = ref(false)
const mode = ref<'total' | 'items'>('total')
const total = ref<number | null>(null)
const prices = reactive<Record<number, number | null>>({})
const note = ref('')
const reply = ref('')
const busy = ref('')
const error = ref<ApiError | null>(null)

function start() {
  composing.value = true
  error.value = null
  total.value = null
  note.value = ''
  for (const i of props.quotation.items ?? []) prices[i.rfq_item_id] = Number(i.unit_price)
}
const itemsTotal = computed(() => (props.quotation.items ?? []).reduce((s, i) => s + (prices[i.rfq_item_id] ?? Number(i.unit_price)) * i.quantity, 0))
const saving = computed(() => Number(props.quotation.total_amount) - (mode.value === 'total' ? (total.value ?? Number(props.quotation.total_amount)) : itemsTotal.value))

async function run(key: string, path: string, body?: Record<string, unknown>) {
  busy.value = key
  error.value = null
  try {
    const res = await api<unknown>(`${props.base}${path}`, { method: 'POST', body })
    composing.value = false
    reply.value = ''
    emit('done', res.data)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = ''
  }
}
function send() {
  const changed = (props.quotation.items ?? []).filter((i) => prices[i.rfq_item_id] != null && Number(prices[i.rfq_item_id]) !== Number(i.unit_price))
  run('send', '/counter-offer', mode.value === 'total'
    ? { mode: 'total', total: total.value, note: note.value || null }
    : { mode: 'items', items: changed.map((i) => ({ rfq_item_id: i.rfq_item_id, unit_price: prices[i.rfq_item_id] })), note: note.value || null })
}
const firstError = computed(() => (error.value ? Object.values(error.value.errors ?? {})[0]?.[0] ?? error.value.message : ''))
const percent = (o: CounterOffer) => Math.round((1 - Number(o.offer_total) / Number(o.quoted_total)) * 100)
const unitFor = (o: CounterOffer, rfqItemId: number) => o.items?.find((i) => i.rfq_item_id === rfqItemId)?.unit_price
</script>

<template>
  <section v-if="offers.length || canOffer" class="space-y-3 rounded-xl border border-slate-200 p-3 text-sm">
    <header class="flex flex-wrap items-center gap-2">
      <HandCoins class="size-4 text-slate-500" aria-hidden="true" />
      <h3 class="flex-1 font-semibold">{{ $t('nego.title') }}</h3>
      <span v-if="side === 'buyer' && live" class="text-xs text-slate-500">{{ $t('nego.roundsLeft', { n: roundsLeft }) }}</span>
    </header>

    <!-- Open offer -->
    <div v-if="open" class="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p class="font-medium text-amber-950">
        {{ $t(side === 'buyer' ? 'nego.youOffered' : 'nego.buyerOffered', { offer: formatMoney(open.offer_total, locale), quoted: formatMoney(open.quoted_total, locale) }) }}
        <span class="text-amber-800">(−{{ percent(open) }}%)</span>
      </p>
      <ul v-if="open.mode === 'items'" class="space-y-0.5 text-amber-950">
        <li v-for="i in quotation.items ?? []" :key="i.rfq_item_id" class="flex justify-between gap-2">
          <span>{{ i.quantity }} × {{ itemName(i.rfq_item_id) || i.part_name }}</span>
          <span class="tabular-nums" dir="ltr">
            <template v-if="unitFor(open, i.rfq_item_id) && Number(unitFor(open, i.rfq_item_id)) !== Number(i.unit_price)"><s class="text-amber-700">{{ formatMoney(i.unit_price, locale) }}</s> → </template>{{ formatMoney(unitFor(open, i.rfq_item_id) ?? i.unit_price, locale) }}
          </span>
        </li>
      </ul>
      <p v-if="open.note" class="text-amber-900">“{{ open.note }}”</p>

      <template v-if="side === 'buyer'">
        <p class="text-amber-900">{{ $t('nego.waiting') }}</p>
        <button v-if="canAct" type="button" class="btn-ghost" :disabled="!!busy" @click="run('withdraw', '/counter-offer/withdraw')">{{ $t('nego.withdraw') }}</button>
      </template>
      <template v-else-if="canAct">
        <label class="label" :for="`${uid}-reply`">{{ $t('nego.replyNote') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input :id="`${uid}-reply`" v-model="reply" class="input" maxlength="500">
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn-primary" :disabled="!!busy" @click="run('accept', '/counter-offer/accept', { note: reply || null })">{{ $t('nego.accept', { offer: formatMoney(open.offer_total, locale) }) }}</button>
          <button type="button" class="btn-ghost text-danger" :disabled="!!busy" @click="run('decline', '/counter-offer/decline', { note: reply || null })">{{ $t('nego.decline') }}</button>
        </div>
        <p class="text-xs text-amber-900">{{ $t('nego.orRevise') }}</p>
      </template>
    </div>

    <!-- New offer (buyer) -->
    <template v-if="canOffer">
      <button v-if="!composing" type="button" class="btn-ghost" @click="start">{{ $t('nego.make') }}</button>
      <form v-else class="space-y-3" @submit.prevent="send">
        <div role="radiogroup" :aria-label="$t('nego.modeLabel')" class="flex flex-wrap gap-2">
          <label v-for="m in (['total', 'items'] as const)" :key="m" class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2" :class="mode === m ? 'border-brand-600 bg-brand-50' : 'border-slate-200'">
            <input v-model="mode" type="radio" :value="m">{{ $t(`nego.mode.${m}`) }}
          </label>
        </div>
        <div v-if="mode === 'total'">
          <label class="label" :for="`${uid}-total`">{{ $t('nego.yourTotal', { quoted: formatMoney(quotation.total_amount, locale) }) }}</label>
          <input :id="`${uid}-total`" v-model.number="total" class="input max-w-48" type="number" min="0.01" step="0.01" dir="ltr" required>
        </div>
        <table v-else class="w-full">
          <tbody>
            <tr v-for="i in quotation.items ?? []" :key="i.rfq_item_id">
              <td class="py-1 pe-2"><label :for="`${uid}-p-${i.rfq_item_id}`">{{ i.quantity }} × {{ itemName(i.rfq_item_id) || i.part_name }}</label> <span class="text-xs text-slate-500">({{ formatMoney(i.unit_price, locale) }})</span></td>
              <td class="w-36 py-1"><input :id="`${uid}-p-${i.rfq_item_id}`" v-model.number="prices[i.rfq_item_id]" class="input" type="number" min="0.01" step="0.01" dir="ltr"></td>
            </tr>
          </tbody>
        </table>
        <p v-if="saving > 0" class="text-success">{{ $t('nego.saving', { amount: formatMoney(String(saving.toFixed(2)), locale) }) }}</p>
        <div>
          <label class="label" :for="`${uid}-note`">{{ $t('nego.note') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input :id="`${uid}-note`" v-model="note" class="input" maxlength="500" :placeholder="$t('nego.notePlaceholder')">
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="submit" class="btn-primary" :disabled="!!busy || saving <= 0">{{ $t('nego.send') }}</button>
          <button type="button" class="btn-ghost" @click="composing = false">{{ $t('common.cancel') }}</button>
        </div>
        <p class="text-xs text-slate-500">{{ $t('nego.help') }}</p>
      </form>
    </template>

    <p v-if="firstError" class="field-error" role="alert">{{ firstError }}</p>

    <!-- History -->
    <ol v-if="offers.some((o) => o !== open)" class="space-y-1 border-t border-slate-100 pt-2">
      <li v-for="o in offers.filter((x) => x !== open)" :key="o.id" class="flex flex-wrap items-center gap-2 text-slate-600">
        <span class="tabular-nums" dir="ltr">{{ formatMoney(o.offer_total, locale) }}</span>
        <span class="text-xs text-slate-400">{{ $t('nego.vs', { quoted: formatMoney(o.quoted_total, locale) }) }}</span>
        <StatusPill :status="o.status" :label="$t(`nego.status.${o.status}`)" />
        <span v-if="o.response_note" class="w-full text-xs text-slate-500">“{{ o.response_note }}”</span>
      </li>
    </ol>
  </section>
</template>
