<script setup lang="ts">
import type { VehicleSelection } from '~/types/api'

export interface FitmentInput {
  make_id: number | null
  model_id: number | null
  generation_id: number | null
  engine_id: number | null
  year_from: number | null
  year_to: number | null
}

/** Edits a list of vehicle fitments (the vehicles a listing is confirmed to fit). */
const rows = defineModel<FitmentInput[]>({ required: true })
defineProps<{ errorFor?: (key: string) => string | undefined }>()

const add = () => rows.value.push({ make_id: null, model_id: null, generation_id: null, engine_id: null, year_from: null, year_to: null })

function selection(f: FitmentInput): VehicleSelection {
  return { make_id: f.make_id, model_id: f.model_id, generation_id: f.generation_id, engine_id: f.engine_id, year: null }
}
function update(i: number, s: VehicleSelection) {
  const r = rows.value[i]!
  Object.assign(r, { make_id: s.make_id, model_id: s.model_id, generation_id: s.generation_id, engine_id: s.engine_id })
}
const yearNum = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v))
</script>

<template>
  <div class="space-y-3">
    <div v-for="(f, i) in rows" :key="i" class="rounded-lg border border-slate-200 p-3">
      <VehiclePicker :model-value="selection(f)" compact hide-year @update:model-value="update(i, $event)" />
      <div class="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <label class="flex items-center gap-1">
          {{ $t('inventory.yearFrom') }}
          <input :value="f.year_from" type="number" min="1950" max="2100" class="input w-24" dir="ltr" @input="f.year_from = yearNum(($event.target as HTMLInputElement).value)">
        </label>
        <label class="flex items-center gap-1">
          {{ $t('inventory.yearTo') }}
          <input :value="f.year_to" type="number" min="1950" max="2100" class="input w-24" dir="ltr" @input="f.year_to = yearNum(($event.target as HTMLInputElement).value)">
        </label>
        <button type="button" class="ms-auto text-danger hover:underline" @click="rows.splice(i, 1)">{{ $t('common.remove') }}</button>
      </div>
      <p v-for="k in ['make_id', 'model_id', 'generation_id', 'engine_id', 'year_to']" :key="k" class="field-error">
        {{ errorFor?.(`fitments.${i}.${k}`) }}
      </p>
    </div>
    <button type="button" class="btn-ghost" @click="add">{{ $t('inventory.addVehicle') }}</button>
  </div>
</template>
