<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const route = useRoute()
</script>

<template>
  <CaseView :id="String(route.params.id)" side="buyer" />
</template>
