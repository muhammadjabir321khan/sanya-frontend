<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const route = useRoute()
const { t, te } = useI18n()
const key = computed(() => `nav.${String((route.params.section as string[])[0] ?? '')}`)
const title = computed(() => (te(key.value) ? t(key.value) : t('portal.garageTitle')))
useSeoMeta({ title, robots: 'noindex' })
</script>

<template>
  <ComingSoon :title="title" />
</template>
