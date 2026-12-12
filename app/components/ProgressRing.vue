<script setup lang="ts">
/** A small circular progress indicator (0–1), with a check when complete. */
const props = withDefaults(defineProps<{ value: number; size?: number }>(), { size: 26 })
const r = 9
const c = 2 * Math.PI * r
const done = computed(() => props.value >= 1)
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" aria-hidden="true" class="shrink-0">
    <circle cx="12" cy="12" :r="r" fill="none" stroke="currentColor" stroke-width="2.5" class="text-slate-200" />
    <circle
      v-if="!done"
      cx="12"
      cy="12"
      :r="r"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      class="text-slate-900"
      :stroke-dasharray="`${Math.max(0.04, value) * c} ${c}`"
      transform="rotate(-90 12 12)"
    />
    <template v-else>
      <circle cx="12" cy="12" r="10" class="fill-success-dot" />
      <path d="m8 12.5 2.6 2.5L16 9.5" fill="none" stroke="#06281a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    </template>
  </svg>
</template>
