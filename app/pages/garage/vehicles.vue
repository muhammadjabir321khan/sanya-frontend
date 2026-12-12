<script setup lang="ts">
import type { FuelType, Transmission, Vehicle, VehicleScan, VehicleSelection, VinDecodeResult } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('nav.vehicles'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const canManage = computed(() => auth.can('vehicles.manage'))
const emirates = ['sharjah', 'dubai', 'ajman', 'umm_al_quwain', 'ras_al_khaimah', 'fujairah', 'abu_dhabi']
const transmissions: Transmission[] = ['automatic', 'manual', 'cvt', 'dct']
const fuels: FuelType[] = ['petrol', 'diesel', 'hybrid', 'electric', 'lpg']

const search = ref('')
const { data: listing, refresh, pending } = await useAsyncData(
  () => `vehicles-${auth.company?.id}`,
  async () => {
    const res = await api<Vehicle[]>('/vehicles', { query: { q: search.value || undefined } })
    return { list: res.data, ocr: !!res.meta.ocr_enabled }
  },
  { default: () => ({ list: [] as Vehicle[], ocr: false }), watch: [() => auth.company?.id] },
)
const vehicles = computed(() => listing.value.list)
const ocrEnabled = computed(() => listing.value.ocr && canManage.value)
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(refresh, 300)
})

// ---- form ----
const blankSel = (): VehicleSelection => ({ make_id: null, model_id: null, generation_id: null, engine_id: null, year: null })
const blank = () => ({
  chassis_number: '', transmission: null as Transmission | null, fuel_type: null as FuelType | null,
  plate_emirate: 'sharjah' as string | null, plate_code: '', plate_number: '', color: '', nickname: '', notes: '',
  registration_expiry: '',
})
const editingId = ref<string | 'new' | null>(null)
const sel = ref<VehicleSelection>(blankSel())
const form = reactive(blank())
const error = ref<ApiError | null>(null)
const saving = ref(false)
const picker = ref<{ apply: (s: Partial<VehicleSelection>) => Promise<void> } | null>(null)

// ---- registration card (Mulkiya) OCR: values are suggestions until the user confirms them ----
const scan = ref<VehicleScan | null>(null)
const scanning = ref(false)
const confirmed = ref(false)
const keepCopy = ref(false)
const afterSave = ref<'rfq' | null>(null)

function resetScan(open = false) {
  scan.value = null
  scanning.value = open
  confirmed.value = false
  keepCopy.value = false
}

async function onScanned(s: VehicleScan) {
  scan.value = s
  scanning.value = false
  confirmed.value = false
  const f = s.fields
  if (f.chassis_number) form.chassis_number = f.chassis_number.value
  if (f.plate_emirate) form.plate_emirate = f.plate_emirate.value
  if (f.plate_code) form.plate_code = f.plate_code.value
  if (f.plate_number) form.plate_number = f.plate_number.value
  if (f.color) form.color = f.color.value
  if (f.registration_expiry) form.registration_expiry = f.registration_expiry.value
  if (f.make) {
    // Generation and engine come from the chassis number only when it agrees with the card.
    const vin = s.vin?.make?.id === f.make.value.id ? s.vin : null
    const sameModel = !!vin && (!f.model || vin.model?.id === f.model.value.id)
    await picker.value?.apply({
      make_id: f.make.value.id,
      model_id: f.model?.value.id ?? (sameModel ? vin?.model?.id ?? null : null),
      generation_id: sameModel ? vin?.generation?.id ?? null : null,
      engine_id: vin?.engine?.id ?? null,
      year: f.year?.value ?? sel.value.year,
    })
  } else if (f.year) {
    sel.value = { ...sel.value, year: f.year.value }
  }
}

type ScanKey = keyof VehicleScan['fields']
/** Amber outline on values OCR was unsure about, so the user checks those first. */
const unsure = (...keys: ScanKey[]) => keys.some((k) => {
  const c = scan.value?.fields[k]?.confidence
  return c === 'low' || c === 'medium'
})
const hl = (...keys: ScanKey[]) => (unsure(...keys) ? 'ring-2 ring-warning/30' : '')

function startNew(withScan = false) {
  sel.value = blankSel()
  Object.assign(form, blank())
  decoded.value = null
  error.value = null
  resetScan(withScan)
  editingId.value = 'new'
}

function startEdit(v: Vehicle) {
  sel.value = { make_id: v.make.id, model_id: v.model.id, generation_id: v.generation?.id ?? null, engine_id: v.engine?.id ?? null, year: v.year }
  Object.assign(form, {
    chassis_number: v.chassis_number ?? '', transmission: v.transmission, fuel_type: v.fuel_type,
    plate_emirate: v.plate.emirate, plate_code: v.plate.code ?? '', plate_number: v.plate.number ?? '',
    color: v.color ?? '', nickname: v.nickname ?? '', notes: v.notes ?? '',
    registration_expiry: v.registration_expiry ?? '',
  })
  resetScan()
  decoded.value = null
  error.value = null
  editingId.value = v.id
}

const nullIfEmpty = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? null : v]))

async function save() {
  saving.value = true
  error.value = null
  try {
    const body = {
      ...sel.value,
      ...nullIfEmpty(form),
      ...(scan.value ? { scan_id: scan.value.id, keep_registration: keepCopy.value } : {}),
    }
    const res = editingId.value === 'new'
      ? await api<Vehicle>('/vehicles', { method: 'POST', body })
      : await api<Vehicle>(`/vehicles/${editingId.value}`, { method: 'PUT', body })
    editingId.value = null
    resetScan()
    if (afterSave.value === 'rfq') return navigateTo({ path: '/garage/rfqs/new', query: { vehicle: res.data.id } })
    await refresh()
  } catch (e) {
    error.value = e as ApiError
    // The scan expired (24 h): keep the typed values, drop the link to the card images.
    if (error.value.first('scan_id')) scan.value = null
  } finally {
    saving.value = false
  }
}

async function remove(v: Vehicle) {
  if (!confirm(t('vehicles.confirmDelete', { title: v.nickname || v.title }))) return
  await api(`/vehicles/${v.id}`, { method: 'DELETE' })
  await refresh()
}

const pickerErrors = computed(() => ({
  make_id: error.value?.first('make_id'),
  model_id: error.value?.first('model_id'),
  generation_id: error.value?.first('generation_id'),
  engine_id: error.value?.first('engine_id'),
  year: error.value?.first('year'),
}))

// ---- VIN / frame-number helper ----
const decoded = ref<VinDecodeResult | null>(null)
const decoding = ref(false)
async function decode() {
  if (form.chassis_number.trim().length < 6) return
  decoding.value = true
  try {
    decoded.value = (await api<VinDecodeResult>('/catalogue/decode-vin', { method: 'POST', body: { vin: form.chassis_number }, company: false })).data
  } catch (e) {
    error.value = e as ApiError
  } finally {
    decoding.value = false
  }
}
const canApply = computed(() => !!decoded.value?.make)
async function applyDecoded() {
  const d = decoded.value
  if (!d?.make) return
  const year = d.model_year_candidates.length === 1 ? d.model_year_candidates[0] : sel.value.year
  await picker.value?.apply({
    make_id: d.make.id,
    model_id: d.model?.id ?? null,
    generation_id: d.generation?.id ?? null,
    engine_id: d.engine?.id ?? null,
    year: year ?? null,
  })
  decoded.value = null
}

// ---- saved registration card copies (encrypted on the server, streamed to members only) ----
const config = useRuntimeConfig()
const { token, companyId } = useSessionCookies()
async function viewRegistration(v: Vehicle, index: number) {
  const tab = window.open('', '_blank')
  try {
    const blob = await $fetch<Blob>(`/vehicles/${v.id}/registration/${index}`, {
      baseURL: config.public.apiBase,
      responseType: 'blob',
      headers: {
        ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}),
        ...(companyId.value ? { 'X-Company-Id': companyId.value } : {}),
      },
    })
    const url = URL.createObjectURL(blob)
    if (tab) tab.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    tab?.close()
  }
}
async function deleteRegistration(v: Vehicle) {
  if (!confirm(t('vehicleScan.confirmDeleteCopy', { title: v.nickname || v.title }))) return
  await api(`/vehicles/${v.id}/registration`, { method: 'DELETE' })
  await refresh()
}
const today = new Date().toISOString().slice(0, 10)

const partsLink = (v: Vehicle) => ({
  path: '/parts',
  query: Object.fromEntries(Object.entries({ make: v.make.id, model: v.model.id, generation: v.generation?.id, engine: v.engine?.id, year: v.year }).filter(([, x]) => x)),
})
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="text-2xl font-semibold">{{ $t('nav.vehicles') }}</h1>
      <input v-if="editingId === null && (vehicles.length || search)" v-model="search" type="search" class="input ms-auto max-w-xs" :placeholder="$t('vehicles.searchPlaceholder')">
      <button v-if="ocrEnabled && editingId === null" type="button" class="btn-ghost" :class="{ 'ms-auto': !vehicles.length && !search }" @click="startNew(true)">
        {{ $t('vehicleScan.scanButton') }}
      </button>
      <button v-if="canManage && editingId === null" type="button" class="btn-primary" :class="{ 'ms-auto': !ocrEnabled && !vehicles.length && !search }" @click="startNew()">
        {{ $t('vehicles.add') }}
      </button>
    </div>

    <form v-if="editingId !== null" class="card space-y-6" @submit.prevent="save">
      <template v-if="ocrEnabled">
        <RegistrationScan v-if="scanning" @scanned="onScanned" @cancel="scanning = false" />
        <div v-else-if="scan" class="rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm" role="status">
          <p class="font-medium">{{ $t('vehicleScan.reviewTitle') }}</p>
          <p class="text-slate-700">{{ $t('vehicleScan.reviewHelp') }}</p>
          <ul v-if="scan.warnings.length" class="mt-2 list-disc ps-5 text-warning">
            <li v-for="w in scan.warnings" :key="w">{{ w }}</li>
          </ul>
        </div>
        <button v-else type="button" class="text-sm text-brand-600 hover:underline" @click="scanning = true">
          {{ $t('vehicleScan.fillFromCard') }}
        </button>
      </template>

      <section>
        <label class="label" for="vin">{{ $t('vehicles.chassis') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <div class="flex gap-2">
          <input id="vin" v-model="form.chassis_number" class="input flex-1 font-mono uppercase" :class="hl('chassis_number')" dir="ltr" maxlength="30" :placeholder="$t('vehicles.chassisPlaceholder')">
          <button type="button" class="btn-ghost" :disabled="decoding || form.chassis_number.trim().length < 6" @click="decode">
            {{ decoding ? $t('common.loading') : $t('vehicles.decode') }}
          </button>
        </div>
        <p class="mt-1 text-xs text-slate-500">{{ $t('vehicles.chassisHelp') }}</p>
        <p v-if="error?.first('chassis_number')" class="field-error">{{ error.first('chassis_number') }}</p>

        <div v-if="decoded" class="mt-3 rounded-lg border p-3 text-sm" :class="canApply ? 'border-brand-100 bg-brand-50' : 'border-warning/30 bg-warning-soft'">
          <template v-if="canApply">
            <p class="font-medium">
              {{ $t('vehicles.decodedAs') }}
              <span dir="ltr">{{ [decoded.make?.name, decoded.model?.name, decoded.generation?.name, decoded.engine?.code].filter(Boolean).join(' · ') }}</span>
              <template v-if="decoded.model_year_candidates.length"> · <span dir="ltr">{{ decoded.model_year_candidates.join(' / ') }}</span></template>
            </p>
            <p class="mt-1 text-xs text-slate-600">{{ $t('vehicles.decodedCheck') }}</p>
          </template>
          <p v-else>{{ $t('vehicles.decodeFailed') }}</p>
          <ul v-if="decoded.notes.length" class="mt-1 list-disc ps-5 text-xs text-slate-600" dir="ltr">
            <li v-for="n in decoded.notes" :key="n">{{ n }}</li>
          </ul>
          <div class="mt-2 flex gap-2">
            <button v-if="canApply" type="button" class="btn-primary px-3 py-1 text-sm" @click="applyDecoded">{{ $t('vehicles.useThis') }}</button>
            <button type="button" class="btn-ghost px-3 py-1 text-sm" @click="decoded = null">{{ $t('common.cancel') }}</button>
          </div>
        </div>
      </section>

      <div class="rounded-lg" :class="unsure('make', 'model', 'year') ? 'p-2 ring-2 ring-warning/30' : ''">
        <VehiclePicker ref="picker" v-model="sel" required :errors="pickerErrors" />
      </div>

      <section class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="trans">{{ $t('vehicles.transmission') }}</label>
          <select id="trans" v-model="form.transmission" class="input">
            <option :value="null">—</option>
            <option v-for="x in transmissions" :key="x" :value="x">{{ $t(`vehicles.transmissions.${x}`) }}</option>
          </select>
        </div>
        <div>
          <label class="label" for="fuel">{{ $t('vehicles.fuel') }}</label>
          <select id="fuel" v-model="form.fuel_type" class="input">
            <option :value="null">—</option>
            <option v-for="x in fuels" :key="x" :value="x">{{ $t(`vehicles.fuels.${x}`) }}</option>
          </select>
        </div>
        <fieldset class="sm:col-span-2">
          <legend class="label">{{ $t('vehicles.plate') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></legend>
          <div class="grid grid-cols-[2fr_1fr_2fr] gap-2">
            <select v-model="form.plate_emirate" class="input" :class="hl('plate_emirate')" :aria-label="$t('onboarding.emirate')">
              <option :value="null">—</option>
              <option v-for="e in emirates" :key="e" :value="e">{{ $t(`emirates.${e}`) }}</option>
            </select>
            <input v-model="form.plate_code" class="input uppercase" :class="hl('plate_code')" dir="ltr" maxlength="10" :placeholder="$t('vehicles.plateCode')" :aria-label="$t('vehicles.plateCode')">
            <input v-model="form.plate_number" class="input" :class="hl('plate_number')" dir="ltr" inputmode="numeric" maxlength="6" :placeholder="$t('vehicles.plateNumber')" :aria-label="$t('vehicles.plateNumber')">
          </div>
          <p v-if="error?.first('plate_number')" class="field-error">{{ error.first('plate_number') }}</p>
        </fieldset>
        <div>
          <label class="label" for="nick">{{ $t('vehicles.nickname') }}</label>
          <input id="nick" v-model="form.nickname" class="input" maxlength="60" :placeholder="$t('vehicles.nicknamePlaceholder')">
        </div>
        <div>
          <label class="label" for="color">{{ $t('vehicles.color') }}</label>
          <input id="color" v-model="form.color" class="input" :class="hl('color')" maxlength="30">
        </div>
        <div>
          <label class="label" for="regexp">{{ $t('vehicleScan.expiry') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
          <input id="regexp" v-model="form.registration_expiry" type="date" class="input" :class="hl('registration_expiry')" dir="ltr">
          <p v-if="error?.first('registration_expiry')" class="field-error">{{ error.first('registration_expiry') }}</p>
        </div>
        <div class="sm:col-span-2">
          <label class="label" for="notes">{{ $t('vehicles.notes') }}</label>
          <textarea id="notes" v-model="form.notes" rows="2" class="input" />
        </div>
      </section>

      <div v-if="scan" class="space-y-2 text-sm">
        <label class="flex items-start gap-2">
          <input v-model="confirmed" type="checkbox" required class="mt-0.5">
          <span>{{ $t('vehicleScan.confirm') }}</span>
        </label>
        <label class="flex items-start gap-2">
          <input v-model="keepCopy" type="checkbox" class="mt-0.5">
          <span>{{ $t('vehicleScan.keepCopy') }}</span>
        </label>
      </div>
      <p v-if="error?.first('scan_id')" class="field-error">{{ error.first('scan_id') }}</p>

      <p v-if="error && error.status !== 422" class="field-error">{{ error.message }}</p>
      <div class="flex flex-wrap gap-2">
        <button class="btn-primary" :disabled="saving" @click="afterSave = null">{{ $t('common.save') }}</button>
        <button v-if="editingId === 'new' && auth.can('rfqs.create')" class="btn-ghost" :disabled="saving" @click="afterSave = 'rfq'">
          {{ $t('vehicleScan.saveAndRequest') }}
        </button>
        <button type="button" class="btn-ghost" @click="editingId = null">{{ $t('common.cancel') }}</button>
      </div>
    </form>

    <template v-else>
      <div v-if="!vehicles.length && !pending" class="card text-sm text-slate-600">
        {{ search ? $t('vehicles.noMatch') : $t('vehicles.empty') }}
      </div>
      <ul v-else class="grid gap-3 sm:grid-cols-2">
        <li v-for="v in vehicles" :key="v.id" class="card space-y-2">
          <div class="flex items-start gap-2">
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{{ v.nickname || v.title }}</p>
              <p class="text-sm text-slate-600" dir="ltr">
                <template v-if="v.nickname">{{ v.title }} · </template>{{ [v.generation?.name, v.engine_code].filter(Boolean).join(' · ') }}
              </p>
            </div>
            <span v-if="v.plate.number" class="rounded border border-slate-300 px-2 py-0.5 font-mono text-xs" dir="ltr">
              {{ v.plate.emirate ? $t(`emirates.${v.plate.emirate}`) : '' }} {{ v.plate.code }} {{ v.plate.number }}
            </span>
          </div>
          <p v-if="v.chassis_number" class="font-mono text-xs text-slate-500" dir="ltr">{{ v.chassis_number }}</p>
          <p v-if="v.registration_expiry" class="text-xs" :class="v.registration_expiry < today ? 'font-medium text-danger' : 'text-slate-500'">
            {{ $t(v.registration_expiry < today ? 'vehicleScan.expired' : 'vehicleScan.expires', { date: v.registration_expiry }) }}
          </p>
          <div v-if="v.registration_copies" class="flex flex-wrap items-center gap-2 text-xs">
            <span class="text-slate-500">{{ $t('vehicleScan.copy') }}:</span>
            <button v-for="i in v.registration_copies" :key="i" type="button" class="text-brand-600 hover:underline" @click="viewRegistration(v, i - 1)">
              {{ $t('vehicleScan.copySide', { n: i }) }}
            </button>
            <button v-if="canManage" type="button" class="text-danger hover:underline" @click="deleteRegistration(v)">{{ $t('vehicleScan.deleteCopy') }}</button>
          </div>
          <div class="flex flex-wrap gap-3 pt-1 text-sm">
            <NuxtLink :to="partsLink(v)" class="text-brand-600 hover:underline">{{ $t('vehicles.findParts') }}</NuxtLink>
            <NuxtLink v-if="auth.can('rfqs.create')" :to="{ path: '/garage/rfqs/new', query: { vehicle: v.id } }" class="text-brand-600 hover:underline">{{ $t('rfq.requestQuote') }}</NuxtLink>
            <template v-if="canManage">
              <button type="button" class="text-brand-600 hover:underline" @click="startEdit(v)">{{ $t('common.edit') }}</button>
              <button type="button" class="text-danger hover:underline" @click="remove(v)">{{ $t('common.delete') }}</button>
            </template>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>
