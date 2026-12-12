<script setup lang="ts">
/**
 * Date range for reports, in one row above the charts: presets plus custom from/to.
 * Dates are calendar days in Dubai time; the API caps the range at two years.
 */
const period = defineModel<{ from: string; to: string }>({ required: true })
defineProps<{ csv?: boolean; csvBusy?: boolean }>()
const emit = defineEmits<{ csv: [] }>()

const iso = (d: Date) => d.toISOString().slice(0, 10)
function monthsBack(n: number) {
  const to = new Date()
  const from = new Date(to.getFullYear(), to.getMonth() - n + 1, 1, 12)
  return { from: iso(from), to: iso(to) }
}
const presets = computed(() => [
  { key: '3m', ...monthsBack(3) },
  { key: '6m', ...monthsBack(6) },
  { key: '12m', ...monthsBack(12) },
  { key: 'ytd', from: `${new Date().getFullYear()}-01-01`, to: iso(new Date()) },
])
const activePreset = computed(() => presets.value.find((p) => p.from === period.value.from && p.to === period.value.to)?.key)
</script>

<template>
  <div class="flex flex-wrap items-end gap-2">
    <div class="flex overflow-hidden rounded-lg border border-slate-300 text-sm" role="group" :aria-label="$t('reports.period')">
      <button
        v-for="p in presets"
        :key="p.key"
        type="button"
        class="px-3 py-1.5"
        :class="activePreset === p.key ? 'bg-brand-600 text-white' : 'bg-surface hover:bg-slate-50'"
        :aria-pressed="activePreset === p.key"
        @click="period = { from: p.from, to: p.to }"
      >
        {{ $t(`reports.presets.${p.key}`) }}
      </button>
    </div>
    <label class="text-xs text-slate-600">
      {{ $t('reports.from') }}
      <input type="date" class="input mt-0.5 py-1.5" dir="ltr" :value="period.from" :max="period.to" @change="period = { ...period, from: ($event.target as HTMLInputElement).value || period.from }">
    </label>
    <label class="text-xs text-slate-600">
      {{ $t('reports.to') }}
      <input type="date" class="input mt-0.5 py-1.5" dir="ltr" :value="period.to" :min="period.from" @change="period = { ...period, to: ($event.target as HTMLInputElement).value || period.to }">
    </label>
    <button v-if="csv" type="button" class="btn-ghost ms-auto" :disabled="csvBusy" @click="emit('csv')">{{ $t('reports.csv') }}</button>
  </div>
</template>
