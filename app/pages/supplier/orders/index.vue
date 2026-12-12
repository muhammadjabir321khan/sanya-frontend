<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t } = useI18n()
useSeoMeta({ title: () => t('order.title'), robots: 'noindex' })
</script>

<template>
  <OrderList audience="supplier" />
</template>
