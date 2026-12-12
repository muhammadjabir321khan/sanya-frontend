<script setup lang="ts">
/**
 * One measure by month as columns: a single series, so no legend (the title names it).
 * Columns are at most 24px wide with a 4px rounded data end; gridlines are hairlines; only the
 * highest month is labelled. Hover or keyboard focus shows the value, and a table view is included.
 * The time axis always runs left to right, in Arabic too, like the numbers on it.
 */
const props = withDefaults(defineProps<{
  title: string
  series: { month: string; value: number }[]
  format?: (n: number) => string
  height?: number
}>(), { format: undefined, height: 160 })

const { locale } = useI18n()
const intl = computed(() => (locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE'))
const fmt = (n: number) => (props.format ? props.format(n) : n.toLocaleString(intl.value))
const active = ref<number | null>(null)

/** A clean axis top: 1, 2, 2.5 or 5 times a power of ten. */
const top = computed(() => {
  const max = Math.max(0, ...props.series.map((s) => s.value))
  if (max <= 0) return 1
  const pow = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 2.5, 5, 10].map((f) => f * pow).find((v) => v >= max) ?? max
})
const ticks = computed(() => [top.value, top.value / 2, 0])
const peak = computed(() => {
  let best = -1
  props.series.forEach((s, i) => {
    if (s.value > 0 && (best < 0 || s.value > props.series[best]!.value)) best = i
  })
  return best
})
const compact = (n: number) => (n >= 10000
  ? new Intl.NumberFormat(intl.value, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  : n.toLocaleString(intl.value))
const monthLabel = (m: string, withYear: boolean) => {
  const d = new Date(`${m}-01T00:00:00`)
  return d.toLocaleDateString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', withYear ? { month: 'short', year: '2-digit' } : { month: 'short' })
}
const pct = (v: number) => `${(Math.max(0, v) / top.value) * 100}%`
</script>

<template>
  <figure class="card">
    <figcaption class="mb-3 text-sm font-medium">{{ title }}</figcaption>
    <div class="flex gap-2" dir="ltr">
      <div class="relative w-12 shrink-0 text-end text-[11px] tabular-nums text-slate-500" :style="{ height: `${height}px` }" aria-hidden="true">
        <span v-for="(t, i) in ticks" :key="i" class="absolute end-0 -translate-y-1/2" :style="{ top: `${(i / (ticks.length - 1)) * 100}%` }">{{ compact(t) }}</span>
      </div>
      <div class="min-w-0 flex-1">
        <div class="relative" :style="{ height: `${height}px` }">
          <div v-for="(t, i) in ticks" :key="i" class="absolute inset-x-0 border-t border-slate-200" :style="{ top: `${(i / (ticks.length - 1)) * 100}%` }" aria-hidden="true" />
          <div class="absolute inset-0 flex items-end gap-[2px]" role="list" :aria-label="title">
            <div
              v-for="(s, i) in series"
              :key="s.month"
              role="listitem"
              tabindex="0"
              class="relative flex h-full flex-1 cursor-default items-end justify-center outline-none focus-visible:bg-slate-100"
              :aria-label="`${monthLabel(s.month, true)}: ${fmt(s.value)}`"
              @mouseenter="active = i"
              @mouseleave="active = null"
              @focus="active = i"
              @blur="active = null"
            >
              <div
                class="w-full max-w-6 rounded-t-[4px] bg-[#257de0] transition-opacity"
                :class="active !== null && active !== i ? 'opacity-60' : ''"
                :style="{ height: s.value > 0 ? `max(2px, ${pct(s.value)})` : '0' }"
              />
              <span v-if="i === peak && active === null" class="absolute text-[11px] font-medium tabular-nums text-slate-800" :style="{ bottom: `calc(${pct(s.value)} + 4px)` }">{{ compact(s.value) }}</span>
              <div
                v-if="active === i"
                class="pointer-events-none absolute z-10 whitespace-nowrap rounded-md border border-slate-200 bg-surface px-2 py-1 text-xs shadow"
                :style="{ bottom: `calc(${pct(s.value)} + 6px)` }"
              >
                <span class="text-slate-500">{{ monthLabel(s.month, true) }}</span>
                <span class="ms-2 font-medium tabular-nums">{{ fmt(s.value) }}</span>
              </div>
            </div>
          </div>
        </div>
        <div class="mt-1 flex gap-[2px] text-[10px] text-slate-500" aria-hidden="true">
          <span v-for="(s, i) in series" :key="s.month" class="flex-1 truncate text-center">
            {{ series.length > 13 && i % 2 ? '' : monthLabel(s.month, i === 0 || s.month.endsWith('-01')) }}
          </span>
        </div>
      </div>
    </div>
    <details class="mt-2 text-xs">
      <summary class="cursor-pointer text-slate-500">{{ $t('reports.showTable') }}</summary>
      <table class="dt dt-compact">
        <tbody>
          <tr v-for="s in series" :key="s.month">
            <td>{{ monthLabel(s.month, true) }}</td>
            <td class="text-end tabular-nums" dir="ltr">{{ fmt(s.value) }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </figure>
</template>
