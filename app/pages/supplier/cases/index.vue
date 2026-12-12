<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t } = useI18n()
useSeoMeta({ title: () => t('cases.title'), robots: 'noindex' })
</script>

<template>
  <CaseList side="supplier" />
</template>
