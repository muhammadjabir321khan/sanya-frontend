<script setup lang="ts">
import { Camera, ImagePlus, Loader2, Search, X } from 'lucide-vue-next'
import type { MarketListing, SnapItem, SnapResult, SnapStatus, Vehicle } from '~/types/api'

// "Snap a part" (roadmap A9): a photo of a part, its label or box → what it is → marketplace results.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t } = useI18n()
useSeoMeta({ title: () => t('nav.snap'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const MAX = 3

const { data: status, refresh: refreshStatus } = await useAsyncData(`snap-status-${auth.company?.id}`, async () => (await api<SnapStatus>('/parts-snap')).data)
const { data: vehicles } = await useAsyncData('snap-vehicles', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })

const photos = ref<{ file: File; url: string }[]>([])
const note = ref('')
const vehicleId = ref('')
function pick(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files ?? [])
  for (const file of files) {
    if (photos.value.length >= MAX) break
    if (file.type.startsWith('image/')) photos.value.push({ file, url: URL.createObjectURL(file) })
  }
  ;(e.target as HTMLInputElement).value = ''
}
function drop(i: number) {
  URL.revokeObjectURL(photos.value[i]!.url)
  photos.value.splice(i, 1)
}
onBeforeUnmount(() => photos.value.forEach((p) => URL.revokeObjectURL(p.url)))

const reading = ref(false)
const error = ref('')
const result = ref<SnapResult | null>(null)
const matches = ref<Record<number, { items: MarketListing[]; query: Record<string, string | number | undefined> } | null>>({})

const car = computed(() => vehicles.value.find((v) => v.id === vehicleId.value))
/** The marketplace filter for the car: the chosen one, or what the reader made out. */
const carQuery = computed(() => car.value
  ? { make: car.value.make.id, model: car.value.model.id, year: car.value.year }
  : { make: result.value?.vehicle?.make?.id, model: result.value?.vehicle?.model?.id, year: result.value?.vehicle?.year ?? undefined })

async function read() {
  reading.value = true
  error.value = ''
  result.value = null
  matches.value = {}
  try {
    const body = new FormData()
    photos.value.forEach((p) => body.append('photos[]', p.file))
    if (note.value.trim()) body.append('note', note.value.trim())
    if (vehicleId.value) body.append('vehicle_id', vehicleId.value)
    result.value = (await api<SnapResult>('/parts-snap', { method: 'POST', body })).data
    result.value.items.forEach((item, i) => findListings(item, i))
  } catch (e) {
    const err = toApiError(e)
    error.value = Object.values(err.errors).flat()[0] ?? err.message
  } finally {
    reading.value = false
    refreshStatus()
  }
}

/** By part number first; if nothing is listed under it, by name within the category. */
async function findListings(item: SnapItem, i: number) {
  const tries: Record<string, string | number | undefined>[] = []
  if (item.oem_number) tries.push({ q: item.oem_number })
  tries.push({ q: item.name, category: item.category?.slug })
  for (const query of tries) {
    try {
      const res = await api<MarketListing[]>('/marketplace/listings', { company: false, query: { ...query, per_page: 4 } })
      if (res.data.length || query === tries[tries.length - 1]) {
        matches.value[i] = { items: res.data, query }
        return
      }
    } catch {
      matches.value[i] = null
      return
    }
  }
}
const allLink = (i: number) => ({ path: '/products', query: { ...matches.value[i]?.query, ...carQuery.value } })
const quoteLink = (item: SnapItem) => ({ path: '/garage/rfqs/new', query: { name: item.name, oem: item.oem_number ?? undefined, category: item.category?.id, vehicle: vehicleId.value || undefined } })
const ids = { note: useId(), vehicle: useId() }
</script>

<template>
  <div class="max-w-4xl space-y-5">
    <PageHeader :title="$t('nav.snap')" :description="$t('snap.intro')" />

    <section v-if="status && !status.enabled" class="card text-sm">
      <h2 class="font-semibold">{{ $t('snap.offTitle') }}</h2>
      <p class="mt-1 text-slate-600">{{ $t('snap.offText') }}</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <NuxtLink to="/products" class="btn-secondary"><Search class="size-4" aria-hidden="true" />{{ $t('snap.searchInstead') }}</NuxtLink>
        <NuxtLink to="/garage/rfqs/new" class="btn-ghost">{{ $t('snap.quoteInstead') }}</NuxtLink>
      </div>
    </section>

    <form v-else class="card space-y-4" @submit.prevent="read">
      <div>
        <p class="label">{{ $t('snap.photos', { max: MAX }) }}</p>
        <div class="flex flex-wrap gap-3">
          <div v-for="(p, i) in photos" :key="p.url" class="relative size-28 overflow-hidden rounded-xl border border-slate-200">
            <img :src="p.url" :alt="$t('snap.photoN', { n: i + 1 })" class="size-full object-cover">
            <button type="button" class="absolute end-1 top-1 grid size-7 place-items-center rounded-full bg-white/90 shadow" :aria-label="$t('snap.removePhoto', { n: i + 1 })" @click="drop(i)"><X class="size-4" aria-hidden="true" /></button>
          </div>
          <label v-if="photos.length < MAX" class="grid size-28 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-slate-300 text-center text-xs text-slate-600 hover:border-brand-400 hover:bg-brand-50/40">
            <span class="flex flex-col items-center gap-1"><component :is="photos.length ? ImagePlus : Camera" class="size-6 text-slate-400" aria-hidden="true" />{{ photos.length ? $t('snap.addPhoto') : $t('snap.takePhoto') }}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple class="sr-only" :aria-label="$t('snap.takePhoto')" @change="pick">
          </label>
        </div>
        <p class="mt-2 text-xs text-slate-500">{{ $t('snap.tips') }}</p>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div v-if="vehicles.length">
          <label class="label" :for="ids.vehicle">{{ $t('snap.car') }}</label>
          <select :id="ids.vehicle" v-model="vehicleId" class="input">
            <option value="">{{ $t('snap.noCar') }}</option>
            <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} · ${v.title}` : v.title }}</option>
          </select>
        </div>
        <div>
          <label class="label" :for="ids.note">{{ $t('snap.note') }}</label>
          <input :id="ids.note" v-model="note" class="input" maxlength="300" :placeholder="$t('snap.notePlaceholder')">
        </div>
      </div>
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <div class="flex flex-wrap items-center gap-3">
        <button type="submit" class="btn-primary" :disabled="reading || !photos.length || status?.left === 0">
          <Loader2 v-if="reading" class="size-4 animate-spin" aria-hidden="true" />{{ reading ? $t('snap.reading') : $t('snap.identify') }}
        </button>
        <span v-if="status" class="text-xs text-slate-500">{{ $t('snap.left', { n: status.left, limit: status.limit }) }}</span>
      </div>
      <p class="text-xs text-slate-500">{{ $t('snap.privacy') }}</p>
    </form>

    <section v-if="result" class="space-y-4" aria-live="polite">
      <div v-if="!result.items.length" class="card text-sm">
        <h2 class="font-semibold">{{ $t('snap.nothing') }}</h2>
        <p class="mt-1 text-slate-600">{{ $t('snap.nothingHelp') }}</p>
      </div>
      <p v-if="result.vehicle?.make" class="text-sm text-slate-600">{{ $t('snap.carSeen', { car: [result.vehicle.year, result.vehicle.make?.name, result.vehicle.model?.name].filter(Boolean).join(' ') }) }}</p>
      <article v-for="(item, i) in result.items" :key="i" class="card space-y-3">
        <header class="flex flex-wrap items-start gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="text-lg font-semibold text-slate-900">{{ item.name }}</h2>
            <p class="text-sm text-slate-600">
              <span v-if="item.oem_number">{{ $t('snap.number') }} <span class="font-mono" dir="ltr">{{ item.oem_number }}</span></span>
              <span v-if="item.category"><template v-if="item.oem_number"> · </template>{{ item.category.name }}</span>
            </p>
            <NuxtLink v-if="item.part" :to="`/parts/${item.part.id}`" class="text-sm text-brand-600 hover:underline">{{ $t('snap.inCatalogue', { name: item.part.name }) }}</NuxtLink>
          </div>
          <NuxtLink v-if="auth.can('rfqs.create')" :to="quoteLink(item)" class="btn-secondary text-sm">{{ $t('snap.getQuotes') }}</NuxtLink>
        </header>
        <div v-if="matches[i] === undefined" class="flex items-center gap-2 text-sm text-slate-500"><Loader2 class="size-4 animate-spin" aria-hidden="true" />{{ $t('snap.searching') }}</div>
        <template v-else-if="matches[i]?.items.length">
          <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <li v-for="l in matches[i]!.items" :key="l.id" class="flex"><ListingCard :listing="l" compact class="w-full" /></li>
          </ul>
          <NuxtLink :to="allLink(i)" class="inline-block text-sm text-brand-600 hover:underline">{{ $t('snap.seeAll') }}</NuxtLink>
        </template>
        <p v-else class="text-sm text-slate-600">{{ $t('snap.noListings') }}</p>
      </article>
      <p class="text-xs text-slate-500">{{ $t('snap.check') }}</p>
    </section>
  </div>
</template>
