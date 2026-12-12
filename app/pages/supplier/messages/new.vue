<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
</script>

<template>
  <NewConversation side="supplier" />
</template>
