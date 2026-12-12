<script setup lang="ts">
import type { VehicleSelection } from '~/types/api'

/**
 * Cascading make → model → generation → engine → year selects.
 * `required` makes make/model/year mandatory (saving a vehicle); otherwise every level
 * is optional (filtering search results).
 */
const props = withDefaults(defineProps<{ required?: boolean; compact?: boolean; hideYear?: boolean; errors?: Partial<Record<keyof VehicleSelection, string | undefined>> }>(), {
  required: false,
  compact: false,
  hideYear: false,
  errors: () => ({}),
})
const sel = defineModel<VehicleSelection>({ required: true })
const uid = useId()

const { makes, models, generations, engines, loadMakes, loadModels, loadGenerations } = useVehicleCatalogue()

await loadMakes()
await Promise.all([loadModels(sel.value.make_id), loadGenerations(sel.value.model_id)])

const modelOptions = computed(() => (sel.value.make_id ? models.value[sel.value.make_id] ?? [] : []))
const generationOptions = computed(() => (sel.value.model_id ? generations.value[sel.value.model_id] ?? [] : []))
const generation = computed(() => generationOptions.value.find((g) => g.id === sel.value.generation_id) ?? null)
const engineOptions = computed(() => generation.value?.engines ?? (sel.value.make_id ? engines.value[sel.value.make_id] ?? [] : []))

const thisYear = new Date().getFullYear()
const years = computed(() => {
  const from = generation.value?.year_from ?? 1990
  const to = generation.value?.year_to ?? thisYear + 1
  return Array.from({ length: to - from + 1 }, (_, i) => to - i)
})

async function onMake() {
  sel.value = { ...sel.value, model_id: null, generation_id: null, engine_id: null }
  await loadModels(sel.value.make_id)
}
async function onModel() {
  sel.value = { ...sel.value, generation_id: null, engine_id: null }
  await loadGenerations(sel.value.model_id)
}
function onGeneration() {
  const g = generation.value
  const patch: Partial<VehicleSelection> = {}
  if (sel.value.engine_id && g && !g.engines.some((e) => e.id === sel.value.engine_id)) patch.engine_id = null
  if (sel.value.year && g && (sel.value.year < g.year_from || (g.year_to && sel.value.year > g.year_to))) patch.year = null
  sel.value = { ...sel.value, ...patch }
}

/** Used by the VIN helper to fill the picker in one go. */
async function apply(next: Partial<VehicleSelection>) {
  if (next.make_id) await loadModels(next.make_id)
  if (next.model_id) await loadGenerations(next.model_id)
  sel.value = { ...sel.value, ...next }
}
defineExpose({ apply })

const { t } = useI18n()
const anyLabel = (k: string) => (props.required ? t('vehicles.choose') : t(`vehicles.any.${k}`))
const grid = computed(() => (props.compact ? (props.hideYear ? 'grid gap-2 sm:grid-cols-4' : 'grid gap-2 sm:grid-cols-5') : 'grid gap-4 sm:grid-cols-2'))
</script>

<template>
  <div :class="grid">
    <div>
      <label v-if="!compact" class="label" :for="`${uid}-make`">{{ $t('vehicles.make') }}</label>
      <select :id="`${uid}-make`" v-model="sel.make_id" class="input" :required="required" :aria-label="$t('vehicles.make')" @change="onMake">
        <option :value="null" :disabled="required">{{ anyLabel('make') }}</option>
        <option v-for="m in makes" :key="m.id" :value="m.id">{{ m.name }}</option>
      </select>
      <p v-if="errors.make_id" class="field-error">{{ errors.make_id }}</p>
    </div>
    <div>
      <label v-if="!compact" class="label" :for="`${uid}-model`">{{ $t('vehicles.model') }}</label>
      <select :id="`${uid}-model`" v-model="sel.model_id" class="input" :required="required" :disabled="!sel.make_id" :aria-label="$t('vehicles.model')" @change="onModel">
        <option :value="null" :disabled="required">{{ anyLabel('model') }}</option>
        <option v-for="m in modelOptions" :key="m.id" :value="m.id">{{ m.name }}</option>
      </select>
      <p v-if="errors.model_id" class="field-error">{{ errors.model_id }}</p>
    </div>
    <div>
      <label v-if="!compact" class="label" :for="`${uid}-gen`">{{ $t('vehicles.generation') }} <span v-if="required" class="text-slate-400">({{ $t('common.optional') }})</span></label>
      <select :id="`${uid}-gen`" v-model="sel.generation_id" class="input" :disabled="!sel.model_id" :aria-label="$t('vehicles.generation')" @change="onGeneration">
        <option :value="null">{{ $t('vehicles.any.generation') }}</option>
        <option v-for="g in generationOptions" :key="g.id" :value="g.id" dir="ltr">{{ g.name }} ({{ g.year_from }}–{{ g.year_to ?? $t('vehicles.present') }})</option>
      </select>
      <p v-if="errors.generation_id" class="field-error">{{ errors.generation_id }}</p>
    </div>
    <div>
      <label v-if="!compact" class="label" :for="`${uid}-engine`">{{ $t('vehicles.engine') }} <span v-if="required" class="text-slate-400">({{ $t('common.optional') }})</span></label>
      <select :id="`${uid}-engine`" v-model="sel.engine_id" class="input" :disabled="!sel.make_id" :aria-label="$t('vehicles.engine')">
        <option :value="null">{{ $t('vehicles.any.engine') }}</option>
        <option v-for="e in engineOptions" :key="e.id" :value="e.id" dir="ltr">{{ e.code }}{{ e.name && e.name !== e.code ? ` · ${e.name}` : '' }}</option>
      </select>
      <p v-if="errors.engine_id" class="field-error">{{ errors.engine_id }}</p>
    </div>
    <div v-if="!hideYear">
      <label v-if="!compact" class="label" :for="`${uid}-year`">{{ $t('vehicles.year') }}</label>
      <select :id="`${uid}-year`" v-model="sel.year" class="input" :required="required" :aria-label="$t('vehicles.year')">
        <option :value="null" :disabled="required">{{ anyLabel('year') }}</option>
        <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
      </select>
      <p v-if="errors.year" class="field-error">{{ errors.year }}</p>
    </div>
  </div>
</template>
