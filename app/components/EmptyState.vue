<script setup lang="ts">
import type { Component } from 'vue'

/** Says what will appear here and how to make it appear. */
defineProps<{ icon?: Component; title: string; description?: string }>()
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
    <div v-if="icon" class="mb-2 grid size-12 place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-500">
      <component :is="icon" class="size-5" :stroke-width="1.8" />
    </div>
    <p class="text-[15px] font-medium text-slate-900">{{ title }}</p>
    <p v-if="description" class="max-w-sm text-sm text-slate-500">{{ description }}</p>
    <div v-if="$slots.default" class="mt-1"><slot /></div>
  </div>
</template>
