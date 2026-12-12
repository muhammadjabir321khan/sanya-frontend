<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('order.title'), robots: 'noindex' })
</script>

<template>
  <OrderList audience="buyer" />
</template>
