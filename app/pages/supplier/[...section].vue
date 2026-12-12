<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const route = useRoute()
const { t, te } = useI18n()
const key = computed(() => `nav.${String((route.params.section as string[])[0] ?? '')}`)
const title = computed(() => (te(key.value) ? t(key.value) : t('portal.supplierTitle')))
useSeoMeta({ title, robots: 'noindex' })
</script>

<template>
  <ComingSoon :title="title" />
</template>
