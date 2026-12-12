<script setup lang="ts">
defineProps<{ title?: string }>()
</script>

<template>
  <div>
    <h1 v-if="title" class="text-2xl font-semibold">{{ title }}</h1>
    <div class="card text-sm text-slate-600" :class="{ 'mt-6': title }">{{ $t('portal.comingSoon') }}</div>
  </div>
</template>
