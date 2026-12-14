<script setup lang="ts">
// Card payment of an order (Stripe Connect): the buyer pays on Stripe's page, which only holds the
// card; the supplier's confirmation charges it; cancelling lets the hold go or refunds the card.
import type { Order } from '~/types/api'
import { ApiError } from '~/utils/api-error'

const props = defineProps<{ order: Order; side: 'buyer' | 'supplier' }>()
const emit = defineEmits<{ updated: [order: Order] }>()
const { locale } = useI18n()
const api = useApi()
const route = useRoute()
const router = useRouter()
const busy = ref(false)
const error = ref('')
const notice = ref('')

const card = computed(() => props.order.card)
const awaiting = computed(() => card.value?.status === 'awaiting' && props.order.status === 'pending_confirmation')

async function pay() {
  busy.value = true
  error.value = ''
  try {
    const res = await api<{ url: string }>(`/orders/${props.order.id}/card/checkout`, { method: 'POST' })
    await navigateTo(res.data.url, { external: true })
  } catch (e) {
    error.value = e instanceof ApiError ? (e.first('card') ?? e.message) : String(e)
    busy.value = false
  }
}

// Back from Stripe: ask whether the card is now held, then tidy the address bar.
onMounted(async () => {
  const back = route.query.card
  if (props.side !== 'buyer' || !back) return
  router.replace({ query: { ...route.query, card: undefined } })
  if (back === 'cancelled') {
    notice.value = 'cancelled'
    return
  }
  try {
    const res = await api<Order>(`/orders/${props.order.id}/card/refresh`, { method: 'POST' })
    emit('updated', res.data)
  } catch (e) {
    error.value = e instanceof ApiError ? (e.first('card') ?? e.message) : String(e)
  }
})
</script>

<template>
  <section v-if="card" class="card space-y-2 text-sm" :class="awaiting && side === 'buyer' ? 'border-warning/40 bg-warning-soft' : ''" data-testid="card-payment">
    <h2 class="font-semibold">{{ $t('card.title') }}</h2>
    <template v-if="awaiting">
      <p>{{ side === 'buyer' ? $t('card.awaitingBuyer') : $t('card.awaitingSupplier') }}</p>
      <p v-if="side === 'buyer' && notice === 'cancelled'" class="text-slate-600">{{ $t('card.notFinished') }}</p>
      <button v-if="side === 'buyer' && order.can.pay_card" type="button" class="btn-primary w-full" :disabled="busy" @click="pay">
        {{ $t('card.pay', { amount: formatMoney(card.amount, locale) }) }}
      </button>
      <p v-if="side === 'buyer'" class="text-xs text-slate-500">{{ $t('card.payWindow') }}</p>
    </template>
    <p v-else-if="card.status === 'authorised'">{{ side === 'buyer' ? $t('card.heldBuyer', { amount: formatMoney(card.amount, locale) }) : $t('card.heldSupplier', { amount: formatMoney(card.amount, locale) }) }}</p>
    <p v-else-if="card.status === 'captured'" class="text-success">
      {{ $t('card.captured', { amount: formatMoney(card.amount, locale), date: formatDate(card.captured_at, locale) }) }}
    </p>
    <p v-else-if="card.status === 'released'">{{ $t('card.released') }}</p>
    <p v-else-if="card.status === 'cancelled'">{{ $t('card.cancelled') }}</p>
    <p v-if="Number(card.amount_refunded) > 0">{{ $t('card.refunded', { amount: formatMoney(card.amount_refunded, locale) }) }}</p>
    <p v-if="side === 'supplier' && card.fee_total && card.status === 'captured'" class="text-xs text-slate-500">{{ $t('card.fee', { amount: formatMoney(card.fee_total, locale) }) }}</p>
    <p v-if="error" class="field-error">{{ error }}</p>
  </section>
</template>
