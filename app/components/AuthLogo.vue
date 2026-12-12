<script setup lang="ts">
/** The SaniyaParts mark. `tone="orange"` for white backgrounds, the default white tile for dark ones. */
withDefaults(defineProps<{ tone?: 'white' | 'orange' }>(), { tone: 'white' })
</script>

<template>
  <span
    class="grid size-9 shrink-0 place-items-center rounded-xl shadow-sm"
    :class="tone === 'orange' ? 'bg-gradient-to-br from-[#ff8a3d] to-[#ea580c] text-white' : 'bg-white text-[#0b1628]'"
  >
    <svg viewBox="0 0 24 24" class="size-5" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.6 1.9a2.8 2.8 0 0 1 2.8 0l7.2 4.15a2.8 2.8 0 0 1 1.4 2.43v8.3a2.8 2.8 0 0 1-1.4 2.42l-7.2 4.16a2.8 2.8 0 0 1-2.8 0l-7.2-4.16A2.8 2.8 0 0 1 2 16.78v-8.3a2.8 2.8 0 0 1 1.4-2.43l7.2-4.15ZM12 8a4.6 4.6 0 1 0 0 9.2A4.6 4.6 0 0 0 12 8Z" /></svg>
  </span>
</template>
