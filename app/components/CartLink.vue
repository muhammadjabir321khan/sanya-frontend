<script setup lang="ts">
/** Header cart icon with the line count (buyers only). */
const cart = useCartStore()
onMounted(() => {
  if (cart.canUse && !cart.loaded) cart.refresh().catch(() => {})
})
</script>

<template>
  <NuxtLink v-if="cart.canUse" to="/cart" class="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" :aria-label="$t('nav.cart')">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5" aria-hidden="true">
      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
    <span v-if="cart.count" class="absolute -end-0.5 -top-0.5 min-w-4 rounded-full bg-brand-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">{{ cart.count }}</span>
  </NuxtLink>
</template>
