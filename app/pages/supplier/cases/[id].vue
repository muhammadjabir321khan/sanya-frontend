<script setup lang="ts">
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const route = useRoute()
</script>

<template>
  <CaseView :id="String(route.params.id)" side="supplier" />
</template>
