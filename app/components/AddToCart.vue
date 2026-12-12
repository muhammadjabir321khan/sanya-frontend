<script setup lang="ts">
import { ApiError } from '~/utils/api-error'

/** Quantity + "Add to cart" for a marketplace listing (buyers with orders.create only). */
const props = defineProps<{ listingId: string }>()
const auth = useAuthStore()
const cart = useCartStore()
const route = useRoute()
const qty = ref(1)
const busy = ref(false)
const error = ref('')
const added = ref(false)
const qtyId = useId()

const inCart = computed(() => cart.groups.flatMap((g) => g.lines).find((l) => l.listing.id === props.listingId)?.quantity ?? 0)

onMounted(() => {
  if (cart.canUse && !cart.loaded) cart.refresh().catch(() => {})
})

async function add() {
  busy.value = true
  error.value = ''
  added.value = false
  try {
    await cart.add(props.listingId, qty.value)
    added.value = true
  } catch (e) {
    error.value = e instanceof ApiError ? (e.first('quantity') ?? e.first('listing_id') ?? e.message) : String(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="pub-card space-y-3">
    <template v-if="cart.canUse">
      <div class="flex items-end gap-2">
        <div class="w-24">
          <label class="label" :for="qtyId">{{ $t('cart.quantity') }}</label>
          <input :id="qtyId" v-model.number="qty" type="number" min="1" max="999" class="input h-11 rounded-xl" dir="ltr">
        </div>
        <button type="button" class="btn-primary h-11 flex-1 rounded-xl" :disabled="busy || qty < 1" @click="add">{{ $t('cart.add') }}</button>
      </div>
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <p v-else-if="added || inCart" class="text-sm text-success" role="status">
        {{ added ? $t('cart.added') : '' }} {{ inCart ? $t('cart.inCart', { n: inCart }) : '' }}
        · <NuxtLink to="/cart" class="font-medium underline">{{ $t('cart.viewCart') }}</NuxtLink>
      </p>
    </template>
    <template v-else-if="!auth.isLoggedIn">
      <NuxtLink :to="{ path: '/login', query: { redirect: route.fullPath } }" class="btn-primary flex h-11 w-full rounded-xl">{{ $t('cart.add') }}</NuxtLink>
    </template>
    <p v-else class="text-sm text-slate-600">{{ $t('cart.loginToBuy') }}</p>
  </div>
</template>
