<script setup lang="ts">
/** A headline number with its label and an optional line of context (no chart needed). */
defineProps<{ label: string; value: string; hint?: string }>()
</script>

<template>
  <div class="card py-3">
    <p class="text-xs text-slate-500">{{ label }}</p>
    <p class="mt-1 text-xl font-semibold tabular-nums" dir="ltr">{{ value }}</p>
    <p v-if="hint" class="mt-0.5 text-xs text-slate-500">{{ hint }}</p>
  </div>
</template>
