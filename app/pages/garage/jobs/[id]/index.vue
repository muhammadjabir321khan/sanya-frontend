<script setup lang="ts">
import { ArrowLeft, Link2, Play, Plus, Printer, Square, Trash2, Unlink } from 'lucide-vue-next'
import type { JobCardDetail, JobStatus } from '~/types/api'

/*
 * One workshop job (roadmap B2): status, mechanic and bay; the agreed work and the parts fitted;
 * time from a timer or typed in; and the orders that brought the parts. Printable.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const route = useRoute()
const id = route.params.id as string

const { data, error: loadError } = await useAsyncData(`job-${id}`, async () => {
  const res = await api<JobCardDetail>(`/job-cards/${id}`)
  return { card: res.data, mechanics: (res.meta.mechanics ?? []) as { id: number; name: string }[] }
})
const card = computed(() => data.value?.card)
useSeoMeta({ title: () => card.value ? t('job.printTitle', { number: card.value.number }) : t('job.detailTitle'), robots: 'noindex' })

const STATUSES: JobStatus[] = ['waiting', 'in_progress', 'waiting_parts', 'done']
const form = reactive({ status: 'waiting' as JobStatus, mechanic_id: null as number | null, bay: '', notes: '' })
function syncForm() {
  if (!card.value) return
  Object.assign(form, { status: card.value.status, mechanic_id: card.value.mechanic?.id ?? null, bay: card.value.bay ?? '', notes: card.value.notes ?? '' })
}
watch(card, syncForm, { immediate: true })

const busy = ref('')
const failure = ref('')
const notice = ref('')
async function run(key: string, fn: () => Promise<{ data: JobCardDetail; message?: string }>) {
  busy.value = key
  failure.value = ''
  notice.value = ''
  try {
    const res = await fn()
    if (data.value) data.value = { ...data.value, card: res.data }
    return true
  } catch (e) {
    const err = toApiError(e)
    failure.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
    return false
  } finally {
    busy.value = ''
  }
}
const call = (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object) => api<JobCardDetail>(`/job-cards/${id}${path}`, { method, body })

async function save() {
  if (await run('save', () => call('', 'PATCH', { status: form.status, mechanic_id: form.mechanic_id, bay: form.bay.trim() || null, notes: form.notes.trim() || null }))) notice.value = t('job.saved')
}

// Time
const timerSince = computed(() => card.value?.my_timer ? new Date(card.value.my_timer).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' }) : '')
const manual = reactive({ minutes: '' as string | number, note: '' })
async function addTime() {
  if (await run('time', () => call('/times', 'POST', { minutes: Number(manual.minutes), note: manual.note.trim() || null }))) Object.assign(manual, { minutes: '', note: '' })
}

// Parts and work
const labour = computed(() => card.value?.items.filter((i) => i.kind === 'labour') ?? [])
const parts = computed(() => card.value?.items.filter((i) => i.kind === 'part') ?? [])
const qty = (v: string | null) => (v === null ? '' : String(Number(v)))
const newPart = reactive({ name: '', oem_number: '', quantity: 1 })
async function addPart() {
  if (await run('part', () => call('/items', 'POST', { name: newPart.name.trim(), oem_number: newPart.oem_number.trim() || null, quantity: Number(newPart.quantity) }))) {
    Object.assign(newPart, { name: '', oem_number: '', quantity: 1 })
  }
}
const setUsed = (itemId: number, value: string) => run(`used-${itemId}`, () => call(`/items/${itemId}`, 'PATCH', { used_quantity: value === '' ? null : Number(value) }))

// Orders
const orderChoice = ref('')
async function linkOrder() {
  if (orderChoice.value && await run('link', () => call('/orders', 'POST', { order_id: orderChoice.value }))) orderChoice.value = ''
}
const money = (v: string) => formatMoney(v, locale.value)
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-5">
    <NuxtLink to="/garage/jobs" class="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft class="size-4 rtl:-scale-x-100" />{{ $t('job.title') }}</NuxtLink>

    <p v-if="loadError || !card" class="card p-6 text-slate-600">{{ $t('job.notFound') }}</p>
    <template v-else>
      <header class="flex flex-wrap items-start gap-4">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-2xl font-semibold tracking-tight text-slate-900">{{ $t('job.printTitle', { number: card.number }) }}</h1>
            <StatusPill :status="card.status" :label="$t(`job.status.${card.status}`)" />
          </div>
          <p class="mt-1 text-slate-700">
            <span class="font-medium">{{ card.vehicle_label || card.customer_name }}</span>
            <span v-if="card.plate" dir="ltr"> · {{ card.plate }}</span>
            <span v-if="card.odometer_km"> · {{ $t('job.odometer', { km: card.odometer_km.toLocaleString(locale) }) }}</span>
          </p>
          <p class="text-sm text-slate-500">
            {{ $t('job.customer') }}: {{ card.customer_name }}<span v-if="card.customer_phone" dir="ltr"> · {{ card.customer_phone }}</span>
            <template v-if="card.estimate"> · <NuxtLink :to="`/garage/estimates/${card.estimate.id}`" class="text-brand-700 hover:underline">{{ $t('job.fromEstimate', { number: card.estimate.number }) }}</NuxtLink></template>
          </p>
        </div>
        <NuxtLink :to="`/garage/jobs/${card.id}/print`" target="_blank" class="btn-secondary"><Printer class="size-4" aria-hidden="true" />{{ $t('job.print') }}</NuxtLink>
      </header>

      <p v-if="failure" role="alert" class="rounded-lg bg-danger-soft p-3 text-sm text-danger">{{ failure }}</p>
      <p v-if="notice" role="status" class="rounded-lg bg-success-soft p-3 text-sm text-success">{{ notice }}</p>

      <div class="grid gap-5 lg:grid-cols-3">
        <div class="space-y-5 lg:col-span-2">
          <!-- Work -->
          <section v-if="labour.length" class="card p-5">
            <h2 class="font-semibold text-slate-900">{{ $t('job.work.title') }}</h2>
            <ul class="mt-3 divide-y divide-slate-100">
              <li v-for="w in labour" :key="w.id" class="flex items-center gap-3 py-2.5">
                <input
                  type="checkbox" class="size-4 rounded border-slate-300 text-brand-600" :checked="w.done" :disabled="!!busy"
                  :aria-label="$t('job.work.done', { name: w.name })"
                  @change="run(`done-${w.id}`, () => call(`/items/${w.id}`, 'PATCH', { done: ($event.target as HTMLInputElement).checked }))"
                >
                <span class="flex-1" :class="w.done ? 'text-slate-400 line-through' : 'text-slate-800'">{{ w.name }}</span>
                <span class="text-sm tabular-nums text-slate-500">{{ $t('job.work.hours', { n: qty(w.quantity) }) }}</span>
              </li>
            </ul>
          </section>

          <!-- Parts -->
          <section class="card p-5">
            <h2 class="font-semibold text-slate-900">{{ $t('job.parts.title') }}</h2>
            <table class="mt-3 w-full text-sm">
              <thead>
                <tr class="border-b border-slate-200 text-start text-xs uppercase tracking-wide text-slate-500">
                  <th class="py-2 text-start font-medium">{{ $t('job.parts.name') }}</th>
                  <th class="py-2 text-end font-medium">{{ $t('job.parts.planned') }}</th>
                  <th class="py-2 text-end font-medium">{{ $t('job.parts.used') }}</th>
                  <th class="w-10" />
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in parts" :key="p.id" class="border-b border-slate-100 last:border-0">
                  <td class="py-2.5">
                    <span class="font-medium text-slate-800">{{ p.name }}</span>
                    <span v-if="p.oem_number" class="ms-1 font-mono text-xs text-slate-500" dir="ltr">{{ p.oem_number }}</span>
                    <span v-if="!p.from_estimate" class="block text-xs text-slate-500">{{ $t('job.parts.extra') }}</span>
                  </td>
                  <td class="py-2.5 text-end tabular-nums text-slate-600">{{ qty(p.quantity) }}</td>
                  <td class="py-2.5 text-end">
                    <input
                      type="number" min="0" step="1" class="input ms-auto w-20 py-1 text-end" dir="ltr" :value="qty(p.used_quantity)" :disabled="busy === `used-${p.id}`"
                      :aria-label="$t('job.parts.usedFor', { name: p.name })"
                      @change="setUsed(p.id, ($event.target as HTMLInputElement).value)"
                    >
                  </td>
                  <td class="py-2.5 text-end">
                    <button v-if="!p.from_estimate" type="button" class="text-slate-400 hover:text-danger" :aria-label="$t('job.parts.remove', { name: p.name })" @click="run(`rm-${p.id}`, () => call(`/items/${p.id}`, 'DELETE'))"><Trash2 class="size-4" /></button>
                  </td>
                </tr>
              </tbody>
            </table>
            <form class="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4" @submit.prevent="addPart">
              <div class="min-w-48 flex-1">
                <label class="label" for="job-part-name">{{ $t('job.parts.name') }}</label>
                <input id="job-part-name" v-model="newPart.name" class="input" maxlength="150" required minlength="2">
              </div>
              <div class="w-40">
                <label class="label" for="job-part-oem">{{ $t('job.parts.oem') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
                <input id="job-part-oem" v-model="newPart.oem_number" class="input" dir="ltr" maxlength="60">
              </div>
              <div class="w-24">
                <label class="label" for="job-part-qty">{{ $t('job.parts.qty') }}</label>
                <input id="job-part-qty" v-model="newPart.quantity" type="number" min="1" step="1" class="input" dir="ltr" required>
              </div>
              <button type="submit" class="btn-secondary" :disabled="busy === 'part'"><Plus class="size-4" aria-hidden="true" />{{ $t('job.parts.add') }}</button>
            </form>
          </section>

          <!-- Orders -->
          <section class="card p-5">
            <h2 class="font-semibold text-slate-900">{{ $t('job.orders.title') }}</h2>
            <p v-if="!card.orders.length" class="mt-2 text-sm text-slate-500">{{ $t('job.orders.none') }}</p>
            <ul v-else class="mt-3 divide-y divide-slate-100">
              <li v-for="o in card.orders" :key="o.id" class="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <NuxtLink :to="`/garage/orders/${o.id}`" class="font-medium text-brand-700 hover:underline" dir="ltr">{{ o.number }}</NuxtLink>
                <span class="text-slate-600">{{ o.supplier }}</span>
                <StatusPill :status="o.status" :label="$t(`order.statuses.${o.status}`)" />
                <span class="ms-auto tabular-nums" dir="ltr">{{ money(o.total) }}</span>
                <button type="button" class="text-slate-400 hover:text-danger" :aria-label="$t('job.orders.unlink', { number: o.number })" @click="run(`unlink-${o.id}`, () => call(`/orders/${o.id}`, 'DELETE'))"><Unlink class="size-4" /></button>
              </li>
            </ul>
            <div class="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
              <div class="min-w-64 flex-1">
                <label class="label" for="job-order">{{ $t('job.orders.link') }}</label>
                <select id="job-order" v-model="orderChoice" class="input" :disabled="!card.order_choices.length">
                  <option value="">{{ card.order_choices.length ? $t('job.orders.choose') : $t('job.orders.noChoices') }}</option>
                  <option v-for="o in card.order_choices" :key="o.id" :value="o.id">
                    {{ o.number }} · {{ o.supplier }} · {{ money(o.total) }}{{ o.suggested ? ` · ${$t('job.orders.suggested')}` : '' }}
                  </option>
                </select>
              </div>
              <button type="button" class="btn-secondary" :disabled="!orderChoice || busy === 'link'" @click="linkOrder"><Link2 class="size-4" aria-hidden="true" />{{ $t('job.orders.link') }}</button>
              <NuxtLink v-if="card.estimate" :to="`/garage/estimates/${card.estimate.id}`" class="text-sm text-brand-700 hover:underline">{{ $t('job.orders.orderParts') }}</NuxtLink>
            </div>
          </section>
        </div>

        <div class="space-y-5">
          <!-- Status, mechanic, bay -->
          <form class="card space-y-4 p-5" @submit.prevent="save">
            <div>
              <label class="label" for="job-status">{{ $t('job.statusLabel') }}</label>
              <select id="job-status" v-model="form.status" class="input">
                <option v-for="s in STATUSES" :key="s" :value="s">{{ $t(`job.status.${s}`) }}</option>
              </select>
            </div>
            <div>
              <label class="label" for="job-mechanic">{{ $t('job.mechanic') }}</label>
              <select id="job-mechanic" v-model="form.mechanic_id" class="input">
                <option :value="null">{{ $t('job.unassigned') }}</option>
                <option v-for="m in data?.mechanics ?? []" :key="m.id" :value="m.id">{{ m.name }}</option>
              </select>
            </div>
            <div>
              <label class="label" for="job-bay">{{ $t('job.bay') }}</label>
              <input id="job-bay" v-model="form.bay" class="input" maxlength="30" :placeholder="$t('job.bayPlaceholder')">
            </div>
            <div>
              <label class="label" for="job-notes">{{ $t('job.notes') }}</label>
              <textarea id="job-notes" v-model="form.notes" class="input" rows="3" maxlength="2000" />
              <p class="mt-1 text-xs text-slate-500">{{ $t('job.notesHint') }}</p>
            </div>
            <button type="submit" class="btn-primary w-full" :disabled="busy === 'save'">{{ $t('job.save') }}</button>
          </form>

          <!-- Time -->
          <section class="card p-5">
            <h2 class="font-semibold text-slate-900">{{ $t('job.time.title') }}</h2>
            <p class="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{{ formatMinutes(card.logged_minutes, locale) }}</p>
            <p v-if="card.planned_minutes" class="text-sm text-slate-500">{{ $t('job.time.planned', { planned: formatMinutes(card.planned_minutes, locale) }) }}</p>

            <template v-if="card.status !== 'done'">
              <p v-if="card.my_timer" class="mt-3 text-sm text-info" role="status">{{ $t('job.time.running', { time: timerSince }) }}</p>
              <button v-if="card.my_timer" type="button" class="btn-secondary mt-3 w-full" :disabled="busy === 'timer'" @click="run('timer', () => call('/timer/stop', 'POST'))">
                <Square class="size-4" aria-hidden="true" />{{ $t('job.time.stop') }}
              </button>
              <button v-else type="button" class="btn-primary mt-3 w-full" :disabled="busy === 'timer'" @click="run('timer', () => call('/timer/start', 'POST'))">
                <Play class="size-4" aria-hidden="true" />{{ $t('job.time.start') }}
              </button>

              <form class="mt-4 space-y-3 border-t border-slate-100 pt-4" @submit.prevent="addTime">
                <div class="flex gap-3">
                  <div class="w-24">
                    <label class="label" for="job-minutes">{{ $t('job.time.minutes') }}</label>
                    <input id="job-minutes" v-model="manual.minutes" type="number" min="1" max="1440" class="input" dir="ltr" required>
                  </div>
                  <div class="flex-1">
                    <label class="label" for="job-time-note">{{ $t('job.time.note') }}</label>
                    <input id="job-time-note" v-model="manual.note" class="input" maxlength="200">
                  </div>
                </div>
                <button type="submit" class="btn-secondary w-full" :disabled="busy === 'time'"><Plus class="size-4" aria-hidden="true" />{{ $t('job.time.add') }}</button>
              </form>
            </template>

            <p v-if="!card.times.length" class="mt-4 text-sm text-slate-500">{{ $t('job.time.none') }}</p>
            <ul v-else class="mt-4 divide-y divide-slate-100 text-sm">
              <li v-for="e in card.times" :key="e.id" class="flex items-start gap-2 py-2">
                <div class="min-w-0 flex-1">
                  <p class="text-slate-800"><span class="font-medium tabular-nums">{{ formatMinutes(e.minutes, locale) }}</span> · {{ e.user ?? '—' }}<span v-if="!e.ended_at" class="text-info"> · {{ $t('job.time.runningNow') }}</span></p>
                  <p class="text-xs text-slate-500">{{ formatDate(e.started_at, locale) }}<template v-if="e.note"> · {{ e.note }}</template></p>
                </div>
                <button v-if="e.ended_at" type="button" class="text-slate-400 hover:text-danger" :aria-label="$t('job.time.remove', { when: formatDate(e.started_at, locale) })" @click="run(`rmt-${e.id}`, () => call(`/times/${e.id}`, 'DELETE'))"><Trash2 class="size-4" /></button>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>
