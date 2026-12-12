<script setup lang="ts">
import { LocateFixed, Route as RouteIcon } from 'lucide-vue-next'
import type { DeliveryStatus } from '~/types/api'
import type { RoutePlan } from '~/types/routes'

/*
 * Delivery routes (roadmap B11). Drivers: their open jobs as a suggested stop order, from the shop
 * or from where they are. Dispatchers: open jobs grouped by drop-off area, and a suggested route
 * per driver. Suggestions only; the order of work is the driver's.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', needsCompany: true })
const { t } = useI18n()
useSeoMeta({ title: () => t('routes.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()
const isDriver = computed(() => auth.company?.membership?.role === 'driver')

type Board = {
  maps: boolean
  areas: { emirate: string | null; area: string | null; jobs: { id: string; order_number: string; status: DeliveryStatus; driver: string | null; pickup: string; dropoff: string }[] }[]
  drivers: { id: number; name: string; jobs: number }[]
  unassigned: number
}
const errorOf = (e: unknown) => {
  const err = toApiError(e)
  return Object.values(err.errors).flat()[0] ?? err.message
}

// ── Driver ───────────────────────────────────────────────────────────────
const mine = ref<RoutePlan | null>(null)
const mineError = ref('')
const locating = ref(false)
async function loadMine(position?: { lat: number; lng: number }) {
  mineError.value = ''
  try {
    mine.value = (await api<RoutePlan>('/dispatch/my-route', { query: position ?? {} })).data
  } catch (e) {
    mineError.value = errorOf(e)
  }
}
function fromHere() {
  if (!navigator.geolocation) {
    mineError.value = t('routes.noLocation')
    return
  }
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      await loadMine({ lat: p.coords.latitude, lng: p.coords.longitude })
      locating.value = false
    },
    () => {
      mineError.value = t('routes.noLocation')
      locating.value = false
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
  )
}

// ── Dispatcher ───────────────────────────────────────────────────────────
const board = ref<Board | null>(null)
const boardError = ref('')
const plans = ref<Record<number, RoutePlan | string>>({})
const planning = ref<number | null>(null)
async function loadBoard() {
  try {
    board.value = (await api<Board>('/dispatch/board')).data
  } catch (e) {
    boardError.value = errorOf(e)
  }
}
async function plan(driverId: number) {
  if (plans.value[driverId]) {
    delete plans.value[driverId]
    return
  }
  planning.value = driverId
  try {
    plans.value[driverId] = (await api<RoutePlan>(`/dispatch/drivers/${driverId}/route`)).data
  } catch (e) {
    plans.value[driverId] = errorOf(e)
  } finally {
    planning.value = null
  }
}
const areaLabel = (a: Board['areas'][number]) => [a.area ? t(`area.${a.area}`) : null, a.emirate ? t(`emirates.${a.emirate}`) : null].filter(Boolean).join(' · ') || t('routes.noArea')

onMounted(() => (isDriver.value ? loadMine() : loadBoard()))
</script>

<template>
  <div class="max-w-4xl space-y-6">
    <PageHeader :title="isDriver ? $t('routes.myTitle') : $t('routes.title')" :description="isDriver ? $t('routes.myIntro') : $t('routes.intro')">
      <template #actions><NuxtLink to="/delivery" class="btn-secondary">{{ $t('routes.jobs') }}</NuxtLink></template>
    </PageHeader>

    <!-- Driver -->
    <template v-if="isDriver">
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" :disabled="locating" @click="fromHere"><LocateFixed class="size-4" aria-hidden="true" />{{ $t('routes.planFromHere') }}</button>
        <button type="button" class="btn-ghost" @click="loadMine()">{{ $t('routes.planFromShop') }}</button>
      </div>
      <p v-if="mineError" class="card text-sm text-slate-600" role="alert">{{ mineError }}</p>
      <section v-else-if="mine" class="card"><RouteStops :plan="mine" /></section>
    </template>

    <!-- Dispatcher -->
    <template v-else>
      <p v-if="boardError" class="card text-sm text-slate-600" role="alert">{{ boardError }}</p>
      <template v-else-if="board">
        <p v-if="!board.maps" class="card text-sm text-slate-600">{{ $t('routes.mapsOff') }}</p>

        <section class="card space-y-3" :aria-label="$t('routes.drivers')">
          <h2 class="font-semibold">{{ $t('routes.drivers') }}</h2>
          <p v-if="!board.drivers.length" class="text-sm text-slate-500">{{ $t('routes.noDrivers') }}</p>
          <div v-for="d in board.drivers" :key="d.id" class="space-y-3 rounded-xl border border-slate-200 p-3">
            <div class="flex flex-wrap items-center gap-3">
              <p class="flex-1 font-medium">{{ d.name }} <span class="text-sm font-normal text-slate-500">· {{ $t('routes.jobCount', { n: d.jobs }, d.jobs) }}</span></p>
              <button v-if="board.maps" type="button" class="btn-secondary" :disabled="planning !== null" @click="plan(d.id)"><RouteIcon class="size-4" aria-hidden="true" />{{ plans[d.id] ? $t('routes.hide') : $t('routes.suggest') }}</button>
            </div>
            <p v-if="typeof plans[d.id] === 'string'" class="text-sm text-danger">{{ plans[d.id] }}</p>
            <RouteStops v-else-if="plans[d.id]" :plan="plans[d.id] as RoutePlan" />
          </div>
        </section>

        <section class="card space-y-3" :aria-label="$t('routes.byArea')">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="font-semibold">{{ $t('routes.byArea') }}</h2>
            <p v-if="board.unassigned" class="text-sm text-warning">{{ $t('routes.unassigned', { n: board.unassigned }, board.unassigned) }}</p>
          </div>
          <p v-if="!board.areas.length" class="text-sm text-slate-500">{{ $t('routes.noJobs') }}</p>
          <div v-for="a in board.areas" :key="`${a.emirate}-${a.area}`" class="rounded-xl border border-slate-200 p-3">
            <p class="font-medium">{{ areaLabel(a) }} <span class="text-sm font-normal text-slate-500">· {{ $t('routes.jobCount', { n: a.jobs.length }, a.jobs.length) }}</span></p>
            <ul class="mt-2 divide-y divide-slate-100 text-sm">
              <li v-for="j in a.jobs" :key="j.id" class="flex flex-wrap items-center gap-2 py-1.5">
                <NuxtLink :to="`/delivery/${j.id}`" class="font-mono text-xs underline" dir="ltr">{{ j.order_number }}</NuxtLink>
                <span class="text-slate-600">{{ j.pickup }} → {{ j.dropoff }}</span>
                <span class="ms-auto rounded-full px-2 py-0.5 text-xs" :class="deliveryStatusClass(j.status)">{{ $t(`delivery.statuses.${j.status}`) }}</span>
                <span class="text-xs" :class="j.driver ? 'text-slate-500' : 'text-warning'">{{ j.driver ?? $t('delivery.unassigned') }}</span>
              </li>
            </ul>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
