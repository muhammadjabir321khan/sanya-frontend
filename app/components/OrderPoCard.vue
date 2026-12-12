<script setup lang="ts">
/**
 * Purchase order (roadmap A5). Buyer: see, add or change the PO number until delivery and download
 * the PO PDF. Supplier: see the buyer's PO number to quote on their paperwork.
 */
import { FileText } from 'lucide-vue-next'
import type { Order } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

const props = defineProps<{ order: Order; side: 'buyer' | 'supplier' }>()
const emit = defineEmits<{ updated: [order: Order] }>()
const api = useApi()
const auth = useAuthStore()
const pdf = useInvoice()
const uid = useId()

const before = ['pending_confirmation', 'confirmed', 'processing', 'ready_for_pickup', 'dispatched', 'out_for_delivery']
const canEdit = computed(() => props.side === 'buyer' && auth.can('orders.create') && before.includes(props.order.status))
const editing = ref(false)
const value = ref('')
const busy = ref(false)
const error = ref('')

function start() {
  value.value = props.order.po_number ?? ''
  error.value = ''
  editing.value = true
}
async function save() {
  busy.value = true
  error.value = ''
  try {
    const res = await api<Order>(`/orders/${props.order.id}/po-number`, { method: 'PATCH', body: { po_number: value.value.trim() || null } })
    emit('updated', res.data)
    editing.value = false
  } catch (e) {
    const err = e as ApiError
    error.value = err.first('po_number') ?? err.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="side === 'buyer' || order.po_number" class="card space-y-2 text-sm">
    <h2 class="flex items-center gap-2 font-semibold"><FileText class="size-4 text-slate-500" aria-hidden="true" />{{ $t('po.title') }}</h2>
    <template v-if="!editing">
      <p v-if="order.po_number">{{ $t(side === 'buyer' ? 'po.yours' : 'po.buyers') }}: <span class="font-mono font-medium" dir="ltr">{{ order.po_number }}</span></p>
      <p v-else class="text-slate-500">{{ $t('po.none') }}</p>
      <div v-if="side === 'buyer'" class="flex flex-wrap gap-2">
        <button v-if="canEdit" type="button" class="btn-ghost text-sm" @click="start">{{ order.po_number ? $t('po.change') : $t('po.add') }}</button>
        <button type="button" class="btn-secondary text-sm" :disabled="pdf.busy.value" @click="pdf.download(`/orders/${order.id}/purchase-order`, `PO-${order.po_number ?? order.number}`)">{{ $t('po.download') }}</button>
      </div>
    </template>
    <form v-else class="space-y-2" @submit.prevent="save">
      <label class="label" :for="uid">{{ $t('po.label') }}</label>
      <input :id="uid" v-model="value" class="input" dir="ltr" maxlength="40" :placeholder="$t('po.placeholder')">
      <p v-if="error" class="field-error">{{ error }}</p>
      <div class="flex gap-2">
        <button type="submit" class="btn-primary" :disabled="busy">{{ $t('common.save') }}</button>
        <button type="button" class="btn-ghost" @click="editing = false">{{ $t('common.cancel') }}</button>
      </div>
    </form>
  </section>
</template>
