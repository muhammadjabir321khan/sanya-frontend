<script setup lang="ts">
/**
 * A ring of parts of a whole, with the headline in the centre and a legend beside it (labels and
 * values, so colour is never the only key). Small gaps separate the segments.
 */
const props = withDefaults(
  defineProps<{
    title: string
    segments: { key: string; label: string; value: number; color: string; display?: string }[]
    center: string
    centerLabel?: string
    size?: number
  }>(),
  { size: 168 },
)
const r = 40
const c = 2 * Math.PI * r
const total = computed(() => props.segments.reduce((n, s) => n + Math.max(0, s.value), 0))
const arcs = computed(() => {
  const gap = total.value && props.segments.filter((s) => s.value > 0).length > 1 ? 3.2 : 0
  let offset = 0
  return props.segments.map((s) => {
    const len = total.value ? (Math.max(0, s.value) / total.value) * c : 0
    const arc = { ...s, dash: Math.max(0, len - gap), offset }
    offset += len
    return arc
  })
})
const active = ref<string | null>(null)
const share = (v: number) => (total.value ? `${Math.round((v / total.value) * 100)}%` : '0%')
</script>

<template>
  <div class="flex flex-wrap items-center gap-6">
    <div class="relative shrink-0" :style="{ width: `${size}px`, height: `${size}px` }">
      <svg viewBox="0 0 100 100" class="size-full -rotate-90" role="img" :aria-label="`${title}: ${segments.map((s) => `${s.label} ${s.display ?? s.value}`).join(', ')}`">
        <circle cx="50" cy="50" :r="r" fill="none" stroke="currentColor" class="text-slate-100" stroke-width="11" />
        <circle
          v-for="a in arcs"
          v-show="a.dash > 0"
          :key="a.key"
          cx="50"
          cy="50"
          :r="r"
          fill="none"
          :stroke="a.color"
          stroke-width="11"
          stroke-linecap="round"
          :stroke-dasharray="`${a.dash} ${c}`"
          :stroke-dashoffset="-a.offset"
          class="transition-opacity"
          :class="active && active !== a.key ? 'opacity-40' : ''"
        />
      </svg>
      <div class="absolute inset-0 grid place-items-center text-center">
        <div>
          <p class="text-2xl font-semibold tracking-tight text-slate-950 tabular-nums">{{ center }}</p>
          <p v-if="centerLabel" class="text-xs text-slate-500">{{ centerLabel }}</p>
        </div>
      </div>
    </div>
    <ul class="min-w-36 flex-1 space-y-3">
      <li
        v-for="s in segments"
        :key="s.key"
        class="cursor-default"
        @pointerenter="active = s.key"
        @pointerleave="active = null"
      >
        <p class="flex items-center gap-2 text-xs text-slate-500">
          <span class="size-2 rounded-full" :style="{ background: s.color }" aria-hidden="true" />{{ s.label }}
        </p>
        <p class="mt-0.5 flex items-baseline justify-between gap-3 ps-4">
          <span class="text-lg font-semibold text-slate-950 tabular-nums">{{ s.display ?? s.value }}</span>
          <span class="text-xs text-slate-400 tabular-nums">{{ share(s.value) }}</span>
        </p>
      </li>
    </ul>
  </div>
</template>
