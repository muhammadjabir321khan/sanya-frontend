<script setup lang="ts" generic="T extends string">
/** Pill tabs for list filters, with optional counts. */
defineProps<{ tabs: { value: T; label: string; count?: number | null }[]; label: string }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div role="tablist" :aria-label="label" class="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-slate-200 bg-slate-50 p-1">
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      role="tab"
      :aria-selected="model === tab.value"
      class="flex h-8 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition"
      :class="model === tab.value ? 'bg-slate-200 font-medium text-slate-950 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]' : 'text-slate-500 hover:text-slate-900'"
      @click="model = tab.value"
    >
      {{ tab.label }}
      <span
        v-if="tab.count"
        class="grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums"
        :class="model === tab.value ? 'bg-lime text-[#1d2405]' : 'bg-slate-100 text-slate-700'"
      >{{ tab.count }}</span>
    </button>
  </div>
</template>
