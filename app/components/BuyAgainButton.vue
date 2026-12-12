<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import type { BuyAgainResult } from '~/types/api'

/** Puts a past order's parts back in the cart at today's prices, and says what could not be added. */
const props = defineProps<{ orderId: string }>()
const api = useApi()
const auth = useAuthStore()
const busy = ref(false)
const result = ref<BuyAgainResult | null>(null)
const failure = ref('')

async function run() {
  busy.value = true
  failure.value = ''
  try {
    result.value = (await api<BuyAgainResult>(`/orders/${props.orderId}/reorder`, { method: 'POST' })).data
    await useCartStore().refresh()
  } catch (e) {
    failure.value = toApiError(e).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="auth.can('orders.create')" class="space-y-2">
    <button type="button" class="btn-secondary w-full" :disabled="busy" @click="run"><RotateCcw class="size-4" />{{ $t('saved.buyAgain') }}</button>
    <p class="text-xs text-slate-500">{{ $t('saved.priceNote') }}</p>
    <BuyAgainResult v-if="result" :result="result" />
    <p v-if="failure" class="field-error">{{ failure }}</p>
  </div>
</template>
