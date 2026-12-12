<script setup lang="ts">
/**
 * Weekly demand as small columns: the past weeks solid, the forecast weeks hatched and paler, after
 * a small gap. One measure, so the caller names it; the forecast is told apart by texture as well as
 * shade, never colour alone. Hover or keyboard focus shows the week and its value.
 * Time runs left to right, in Arabic too.
 */
const props = withDefaults(defineProps<{
  label: string
  weeks: string[]
  series: number[]
  forecast: number[]
  height?: number
}>(), { height: 44 })

const { t, locale } = useI18n()
const active = ref<string | null>(null)
const intl = computed(() => (locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB'))
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(intl.value, { day: 'numeric', month: 'short' })
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const top = computed(() => Math.max(1, ...props.series, ...props.forecast))
const bars = computed(() => {
  const last = props.weeks[props.weeks.length - 1] ?? ''
  return [
    ...props.series.map((v, i) => ({ key: `a${i}`, value: v, ahead: false, week: props.weeks[i] ?? '' })),
    ...props.forecast.map((v, i) => ({ key: `f${i}`, value: v, ahead: true, week: last ? addDays(last, (i + 1) * 7) : '' })),
  ]
})
const tip = (b: { value: number; ahead: boolean; week: string }) => (b.ahead
  ? t('insights.trends.tipAhead', { week: day(b.week), n: Math.round(b.value) })
  : t('insights.trends.tip', { week: day(b.week), n: b.value }))
const summary = computed(() => t('insights.trends.chartLabel', {
  label: props.label,
  values: props.series.join(', '),
  ahead: props.forecast.map((v) => Math.round(v)).join(', '),
}))
</script>

<template>
  <div class="relative flex items-end" dir="ltr" role="img" :aria-label="summary" :style="{ height: `${height}px` }">
    <div
      v-for="(b, i) in bars"
      :key="b.key"
      class="relative flex h-full flex-1 items-end justify-center"
      :class="i === series.length ? 'ms-1.5' : 'ms-[2px] first:ms-0'"
      @mouseenter="active = b.key"
      @mouseleave="active = null"
    >
      <div
        class="w-full max-w-3 rounded-t-[3px]"
        :class="[b.ahead ? 'forecast-bar' : 'bg-[#257de0]', active && active !== b.key ? 'opacity-60' : '']"
        :style="{ height: b.value > 0 ? `max(2px, ${(b.value / top) * 100}%)` : '1px' }"
      />
      <div
        v-if="active === b.key"
        class="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border border-slate-200 bg-surface px-2 py-1 text-xs shadow"
      >
        {{ tip(b) }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.forecast-bar {
  background: repeating-linear-gradient(135deg, rgb(37 125 224 / 0.55) 0 2px, rgb(37 125 224 / 0.15) 2px 5px);
  box-shadow: inset 0 0 0 1px rgb(37 125 224 / 0.55);
}
</style>
