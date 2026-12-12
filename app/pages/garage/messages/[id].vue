<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const route = useRoute()
</script>

<template>
  <ConversationView :id="String(route.params.id)" :key="String(route.params.id)" side="buyer" />
</template>
