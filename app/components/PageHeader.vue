<script setup lang="ts">
/** One per page: title, a one-line description, actions on the end side. */
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <header class="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div class="min-w-0">
      <h1 class="text-2xl font-semibold tracking-tight text-slate-950 md:text-[28px]">{{ title }}</h1>
      <p v-if="description || $slots.description" class="mt-1 max-w-2xl text-sm text-slate-500">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
