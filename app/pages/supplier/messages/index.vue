<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t } = useI18n()
useSeoMeta({ title: () => t('messages.title'), robots: 'noindex' })
</script>

<template>
  <ConversationList side="supplier" />
</template>
