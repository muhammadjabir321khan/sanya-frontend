<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('cases.title'), robots: 'noindex' })
</script>

<template>
  <CaseList side="buyer" />
</template>
