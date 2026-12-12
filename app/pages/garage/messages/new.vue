<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
</script>

<template>
  <NewConversation side="buyer" />
</template>
