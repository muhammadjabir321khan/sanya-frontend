<script setup lang="ts">
import type { Part, PartCondition, Rfq, Vehicle, VehicleSelection } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/**
 * Create or edit an RFQ draft. The vehicle comes from the garage's saved vehicles or is
 * picked by hand; each item is a catalogue part or a free-text name with optional OEM number.
 */
const props = defineProps<{ rfq?: Rfq | null; prefill?: { part?: Part | null; vehicleId?: string; name?: string; oem?: string; categoryId?: number } }>()
const emit = defineEmits<{ saved: [rfq: Rfq] }>()
const api = useApi()
const uid = useId()

const [{ data: vehicles }, { data: categories }] = await Promise.all([
  useAsyncData('rfq-form-vehicles', async () => (await api<Vehicle[]>('/vehicles')).data, { default: () => [] as Vehicle[] }),
  usePartCategories(),
])

interface ItemRow {
  key: number
  id?: number
  part: { id: string; name: string; oem_number: string | null } | null
  name: string
  oem_number: string
  category_id: number | null
  quantity: number
  conditions: PartCondition[]
  description: string
}
let nextKey = 0
const blankItem = (): ItemRow => ({ key: nextKey++, part: null, name: '', oem_number: '', category_id: null, quantity: 1, conditions: [], description: '' })

const r = props.rfq
const vehicleId = ref<string>(r?.vehicle.id ?? props.prefill?.vehicleId ?? '')
const sel = ref<VehicleSelection>({
  make_id: r?.vehicle.make?.id ?? null,
  model_id: r?.vehicle.model?.id ?? null,
  generation_id: r?.vehicle.generation?.id ?? null,
  engine_id: r?.vehicle.engine?.id ?? null,
  year: r?.vehicle.year ?? null,
})
const form = reactive({
  vin: r?.vehicle.vin ?? '',
  delivery_area: r?.delivery_area ?? useAuthStore().company?.area ?? '',
  delivery_address: r?.delivery_address ?? '',
  needed_by: r?.needed_by ?? '',
  expiry_days: r?.expiry_days ?? 3,
  notes: r?.notes ?? '',
  audience: (r?.audience ?? 'all') as 'all' | 'preferred',
})
// Who receives the request: all matching suppliers (preferred ones always included) or only preferred ones.
const savedSuppliers = useSavedSuppliers()
await savedSuppliers.load()
const showAudience = computed(() => savedSuppliers.preferredCount.value > 0 || form.audience === 'preferred')
const items = ref<ItemRow[]>(
  r?.items?.length
    ? r.items.map((i) => ({
        key: nextKey++, id: i.id, part: i.part, name: i.name, oem_number: i.oem_number ?? '', category_id: i.category?.id ?? null,
        quantity: i.quantity, conditions: [...i.conditions], description: i.description ?? '',
      }))
    : [blankItem()],
)

const p = props.prefill
if (!r && p?.part) usePart(items.value[0]!, p.part)
else if (!r && (p?.name || p?.oem)) Object.assign(items.value[0]!, { name: p.name ?? '', oem_number: p.oem ?? '', category_id: p.categoryId ?? null })

function usePart(row: ItemRow, part: Part) {
  row.part = { id: part.id, name: part.name, oem_number: part.oem_number }
  row.name = part.name
  row.oem_number = part.oem_number ?? ''
  row.category_id = part.category?.id ?? row.category_id
}
function add() {
  if (items.value.length < 20) items.value.push(blankItem())
}
function remove(i: number) {
  items.value.splice(i, 1)
  if (!items.value.length) items.value.push(blankItem())
}
function toggleCondition(row: ItemRow, c: PartCondition) {
  row.conditions = row.conditions.includes(c) ? row.conditions.filter((x) => x !== c) : [...row.conditions, c]
}

const error = ref<ApiError | null>(null)
const saving = ref(false)
const err = (k: string) => error.value?.first(k)

async function save() {
  saving.value = true
  error.value = null
  const body = {
    vehicle_id: vehicleId.value || null,
    ...(vehicleId.value ? {} : { ...sel.value, vin: form.vin || null }),
    delivery_area: form.delivery_area || null,
    delivery_address: form.delivery_address || null,
    needed_by: form.needed_by || null,
    expiry_days: form.expiry_days,
    notes: form.notes || null,
    audience: form.audience,
    items: items.value.map((i) => ({
      id: i.id, part_id: i.part?.id ?? null, name: i.name || null, oem_number: i.oem_number || null,
      category_id: i.category_id, quantity: i.quantity, conditions: i.conditions, description: i.description || null,
    })),
  }
  try {
    const res = props.rfq
      ? await api<Rfq>(`/rfqs/${props.rfq.id}`, { method: 'PUT', body })
      : await api<Rfq>('/rfqs', { method: 'POST', body })
    emit('saved', res.data)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    saving.value = false
  }
}

const pickedVehicle = computed(() => vehicles.value.find((v) => v.id === vehicleId.value) ?? null)
const conditions = PART_CONDITIONS
const areas = SHARJAH_AREAS
defineExpose({ save })
</script>

<template>
  <form class="space-y-6" novalidate @submit.prevent="save">
    <section class="card space-y-4">
      <h2 class="font-semibold">{{ $t('rfq.vehicle') }}</h2>
      <div v-if="vehicles.length">
        <label class="label" :for="`${uid}-veh`">{{ $t('rfq.fromGarage') }}</label>
        <select :id="`${uid}-veh`" v-model="vehicleId" class="input">
          <option value="">{{ $t('rfq.otherVehicle') }}</option>
          <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} · ` : '' }}{{ v.title }}</option>
        </select>
        <p v-if="pickedVehicle?.chassis_number" class="mt-1 text-xs text-slate-500">VIN {{ pickedVehicle.chassis_number }}</p>
        <p v-if="err('vehicle_id')" class="field-error">{{ err('vehicle_id') }}</p>
      </div>
      <template v-if="!vehicleId">
        <VehiclePicker v-model="sel" :errors="{ make_id: err('make_id'), model_id: err('model_id'), generation_id: err('generation_id'), engine_id: err('engine_id'), year: err('year') }" />
        <div class="max-w-xs">
          <label class="label" :for="`${uid}-vin`">{{ $t('rfq.vin') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input :id="`${uid}-vin`" v-model="form.vin" class="input font-mono uppercase" maxlength="30" autocomplete="off">
          <p v-if="err('vin')" class="field-error">{{ err('vin') }}</p>
        </div>
      </template>
    </section>

    <section class="card space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="font-semibold">{{ $t('rfq.parts') }}</h2>
        <span class="text-xs text-slate-500">{{ items.length }} / 20</span>
      </div>
      <p v-if="err('items')" class="field-error">{{ err('items') }}</p>

      <div v-for="(row, i) in items" :key="row.key" class="space-y-3 rounded-lg border border-slate-200 p-3">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm font-medium text-slate-500">{{ $t('rfq.partN', { n: i + 1 }) }}</p>
          <button v-if="items.length > 1" type="button" class="text-sm text-danger hover:underline" @click="remove(i)">{{ $t('common.remove') }}</button>
        </div>

        <div v-if="row.part" class="flex items-center justify-between rounded-md bg-brand-50 px-3 py-2 text-sm">
          <span>{{ row.part.name }} <span v-if="row.part.oem_number" class="font-mono text-xs text-slate-500">{{ row.part.oem_number }}</span></span>
          <button type="button" class="text-xs text-brand-700 hover:underline" @click="row.part = null">{{ $t('rfq.unlinkPart') }}</button>
        </div>
        <div v-else>
          <p class="label">{{ $t('rfq.findInCatalogue') }}</p>
          <CataloguePartSearch @select="usePart(row, $event)" />
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="label" :for="`${uid}-n${row.key}`">{{ $t('rfq.partName') }}</label>
            <input :id="`${uid}-n${row.key}`" v-model="row.name" class="input" maxlength="150" :placeholder="$t('rfq.partNamePlaceholder')">
            <p v-if="err(`items.${i}.name`)" class="field-error">{{ err(`items.${i}.name`) }}</p>
          </div>
          <div>
            <label class="label" :for="`${uid}-o${row.key}`">{{ $t('rfq.oemNumber') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <input :id="`${uid}-o${row.key}`" v-model="row.oem_number" class="input font-mono" maxlength="60" dir="ltr">
          </div>
          <div>
            <label class="label" :for="`${uid}-c${row.key}`">{{ $t('inventory.category') }}</label>
            <select :id="`${uid}-c${row.key}`" v-model="row.category_id" class="input">
              <option :value="null">{{ $t('rfq.notSure') }}</option>
              <optgroup v-for="c in categories" :key="c.id" :label="c.name">
                <option :value="c.id">{{ $t('parts.allIn', { name: c.name }) }}</option>
                <option v-for="s in c.children" :key="s.id" :value="s.id">{{ s.name }}</option>
              </optgroup>
            </select>
          </div>
          <div>
            <label class="label" :for="`${uid}-q${row.key}`">{{ $t('rfq.quantity') }}</label>
            <input :id="`${uid}-q${row.key}`" v-model.number="row.quantity" type="number" min="1" max="999" class="input w-28">
            <p v-if="err(`items.${i}.quantity`)" class="field-error">{{ err(`items.${i}.quantity`) }}</p>
          </div>
        </div>

        <fieldset>
          <legend class="label">{{ $t('rfq.acceptableConditions') }}</legend>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="c in conditions"
              :key="c"
              type="button"
              class="rounded-full border px-3 py-1 text-sm"
              :class="row.conditions.includes(c) ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600'"
              :aria-pressed="row.conditions.includes(c)"
              @click="toggleCondition(row, c)"
            >
              {{ $t(`condition.${c}`) }}
            </button>
          </div>
          <p class="mt-1 text-xs text-slate-500">{{ $t('rfq.anyConditionHint') }}</p>
        </fieldset>

        <div>
          <label class="label" :for="`${uid}-d${row.key}`">{{ $t('rfq.itemNotes') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <textarea :id="`${uid}-d${row.key}`" v-model="row.description" class="input" rows="2" maxlength="1000" :placeholder="$t('rfq.itemNotesPlaceholder')" />
        </div>
      </div>

      <button type="button" class="btn-ghost" :disabled="items.length >= 20" @click="add">+ {{ $t('rfq.addPart') }}</button>
    </section>

    <section class="card grid gap-4 sm:grid-cols-2">
      <h2 class="font-semibold sm:col-span-2">{{ $t('rfq.deliveryAndDeadline') }}</h2>
      <div>
        <label class="label" :for="`${uid}-area`">{{ $t('rfq.deliveryArea') }}</label>
        <select :id="`${uid}-area`" v-model="form.delivery_area" class="input">
          <option value="">{{ $t('vehicles.choose') }}</option>
          <option v-for="a in areas" :key="a" :value="a">{{ $t(`area.${a}`) }}</option>
        </select>
      </div>
      <div>
        <label class="label" :for="`${uid}-need`">{{ $t('rfq.neededBy') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input :id="`${uid}-need`" v-model="form.needed_by" type="date" class="input">
        <p v-if="err('needed_by')" class="field-error">{{ err('needed_by') }}</p>
      </div>
      <div class="sm:col-span-2">
        <label class="label" :for="`${uid}-addr`">{{ $t('rfq.deliveryAddress') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input :id="`${uid}-addr`" v-model="form.delivery_address" class="input" maxlength="500">
        <p class="mt-1 text-xs text-slate-500">{{ $t('rfq.addressPrivate') }}</p>
      </div>
      <div>
        <label class="label" :for="`${uid}-exp`">{{ $t('rfq.openFor') }}</label>
        <select :id="`${uid}-exp`" v-model.number="form.expiry_days" class="input">
          <option v-for="d in [1, 2, 3, 5, 7, 14]" :key="d" :value="d">{{ $t('rfq.days', { n: d }, d) }}</option>
        </select>
      </div>
      <fieldset v-if="showAudience" class="sm:col-span-2">
        <legend class="label">{{ $t('procure.audience.label') }}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="a in (['all', 'preferred'] as const)" :key="a" class="flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm" :class="form.audience === a ? 'border-accent bg-accent/5' : 'border-slate-200'">
            <input v-model="form.audience" type="radio" :value="a" class="mt-0.5">
            <span>
              <span class="block font-medium">{{ $t(`procure.audience.${a}`) }}</span>
              <span class="block text-xs text-slate-500">{{ $t(`procure.audience.${a}Hint`, { n: savedSuppliers.preferredCount.value }) }}</span>
            </span>
          </label>
        </div>
        <p v-if="err('audience')" class="field-error">{{ err('audience') }}</p>
      </fieldset>
      <div class="sm:col-span-2">
        <label class="label" :for="`${uid}-notes`">{{ $t('rfq.notes') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <textarea :id="`${uid}-notes`" v-model="form.notes" class="input" rows="3" maxlength="2000" />
      </div>
    </section>

    <p v-if="error && !Object.keys(error.errors ?? {}).length" class="field-error">{{ error.message }}</p>
    <div class="flex gap-2">
      <button type="submit" class="btn-primary" :disabled="saving">{{ saving ? $t('common.loading') : $t('rfq.saveDraft') }}</button>
      <slot name="actions" />
    </div>
  </form>
</template>
