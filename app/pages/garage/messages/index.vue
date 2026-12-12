<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('messages.title'), robots: 'noindex' })
</script>

<template>
  <ConversationList side="buyer" />
</template>
