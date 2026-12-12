<script setup lang="ts">
/**
 * Vertical capsule bars (one per day): a full-height track with the share filled in, the value
 * on the fill. For 0–1 measures like the daily response rate. Hover or focus a bar for detail;
 * a table gives the same numbers to screen readers.
 */
const props = withDefaults(
  defineProps<{
    title: string
    bars: { key: string; label: string; value: number | null; detail: string; highlight?: boolean }[]
    height?: number
    empty?: string
  }>(),
  { height: 150, empty: '–' },
)
const active = ref<string | null>(null)
const pct = (v: number | null) => (v === null ? '' : `${Math.round(v * 100)}%`)
</script>

<template>
  <div>
    <div class="flex items-end gap-2 sm:gap-3" :style="{ height: `${height}px` }" aria-hidden="true">
      <div
        v-for="b in bars"
        :key="b.key"
        class="relative flex h-full flex-1 cursor-default justify-center outline-none"
        tabindex="0"
        @pointerenter="active = b.key"
        @pointerleave="active = null"
        @focus="active = b.key"
        @blur="active = null"
      >
        <div class="relative h-full w-full max-w-11 overflow-hidden rounded-full bg-slate-100 shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]">
          <div
            v-if="b.value !== null"
            class="absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-500"
            :class="b.highlight ? 'bg-gradient-to-t from-accent/90 to-accent/60' : 'bg-gradient-to-t from-slate-400 to-slate-200'"
            :style="{ height: `${Math.max(14, b.value * 100)}%` }"
          >
            <span class="absolute inset-x-0 top-2 text-center text-[10px] font-semibold tabular-nums" :class="b.highlight ? 'text-accent-ink' : 'text-slate-700'">{{ pct(b.value) }}</span>
          </div>
          <span v-else class="absolute inset-x-0 bottom-3 text-center text-[10px] text-slate-400">{{ empty }}</span>
        </div>
        <div
          v-if="active === b.key"
          class="pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-lg border border-slate-200 bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-slate-950 shadow-xl"
        >
          <p class="font-medium">{{ b.label }}</p>
          <p class="text-slate-500">{{ b.detail }}</p>
        </div>
      </div>
    </div>
    <div class="mt-2 flex gap-2 sm:gap-3" aria-hidden="true">
      <span v-for="b in bars" :key="b.key" class="flex-1 text-center text-xs" :class="b.highlight ? 'font-semibold text-slate-950' : 'text-slate-500'">{{ b.label }}</span>
    </div>
    <table class="sr-only">
      <caption>{{ title }}</caption>
      <tbody>
        <tr v-for="b in bars" :key="b.key"><th scope="row">{{ b.label }}</th><td>{{ b.detail }}</td></tr>
      </tbody>
    </table>
  </div>
</template>
