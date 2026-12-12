<script setup lang="ts">
import type { ClaimOptions, Dispute, DisputeReason, DisputeResolution } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/**
 * Report a problem with a delivered order. Which reasons are open depends on what the
 * supplier disclosed per item (report window, warranty, return days), so the form only
 * offers what the order is actually eligible for.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const route = useRoute()
const api = useApi()
const orderId = String(route.query.order ?? '')
useSeoMeta({ title: () => t('cases.newTitle'), robots: 'noindex' })

const { data: opts, error: loadError } = await useAsyncData(`claim-options-${orderId}`, async () => (await api<ClaimOptions>(`/orders/${orderId}/claim-options`)).data)
if (!orderId || loadError.value || !opts.value) throw createError({ statusCode: 404, statusMessage: t('order.empty'), fatal: true })

const reason = ref<DisputeReason | ''>('')
const resolution = ref<DisputeResolution | ''>('')
const amount = ref('')
const description = ref('')
const picked = reactive<Record<number, number>>({}) // order_item_id → quantity (0 = not picked)
const busy = ref(false)
const error = ref<ApiError | null>(null)

/** Every reason open on at least one item (or the order), with its latest deadline. */
const reasons = computed(() => {
  const map = new Map<DisputeReason, string>()
  for (const r of [...(opts.value?.order_reasons ?? []), ...(opts.value?.items.flatMap((i) => i.reasons) ?? [])]) {
    const prev = map.get(r.reason)
    if (!prev || r.until > prev) map.set(r.reason, r.until)
  }
  return [...map].map(([r, until]) => ({ reason: r, until }))
})
const needsItems = computed(() => reason.value !== '' && reason.value !== 'late_delivery')
const eligibleItems = computed(() => (opts.value?.items ?? []).filter((i) => i.reasons.some((r) => r.reason === reason.value)))
const resolutions = computed(() => (reason.value ? (opts.value?.resolutions[reason.value] ?? []) : []))
const claimed = computed(() =>
  needsItems.value
    ? eligibleItems.value.reduce((s, i) => s + (picked[i.order_item_id] ?? 0) * Number(i.unit_price), 0)
    : Number(opts.value?.order.total ?? 0),
)
const chosenItems = computed(() => eligibleItems.value.filter((i) => (picked[i.order_item_id] ?? 0) > 0))

watch(reason, () => {
  for (const k of Object.keys(picked)) delete picked[Number(k)]
  if (eligibleItems.value.length === 1) picked[eligibleItems.value[0]!.order_item_id] = eligibleItems.value[0]!.quantity
  resolution.value = resolutions.value[0] ?? ''
})

// Opened from the warranty wallet (or a link): ?reason=warranty&item=<order item id> preselects both.
const presetReason = String(route.query.reason ?? '') as DisputeReason
const presetItem = Number(route.query.item ?? 0)
if (presetReason && reasons.value.some((r) => r.reason === presetReason)) {
  reason.value = presetReason
  nextTick(() => {
    const item = eligibleItems.value.find((i) => i.order_item_id === presetItem)
    if (item) {
      for (const k of Object.keys(picked)) delete picked[Number(k)]
      picked[item.order_item_id] = item.quantity
    }
  })
}

const ready = computed(() => reason.value && resolution.value && description.value.trim().length >= 10 && (!needsItems.value || chosenItems.value.length > 0)
  && (resolution.value !== 'partial_refund' || (Number(amount.value) > 0 && Number(amount.value) <= claimed.value)))

async function submit() {
  busy.value = true
  error.value = null
  try {
    const res = await api<Dispute>(`/orders/${orderId}/disputes`, {
      method: 'POST',
      body: {
        reason: reason.value,
        resolution: resolution.value,
        amount: resolution.value === 'partial_refund' ? Number(amount.value) : null,
        description: description.value,
        items: needsItems.value ? chosenItems.value.map((i) => ({ order_item_id: i.order_item_id, quantity: picked[i.order_item_id] })) : [],
      },
    })
    await navigateTo(`/garage/cases/${res.data.id}?new=1`)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}
const firstError = computed(() => (error.value ? (Object.values(error.value.errors)[0]?.[0] ?? error.value.message) : ''))
const money = (v: string | number) => formatMoney(v, locale.value)
</script>

<template>
  <div v-if="opts" class="mx-auto max-w-3xl space-y-5">
    <NuxtLink :to="`/garage/orders/${orderId}`" class="text-sm text-slate-500 hover:underline">← <span dir="ltr">{{ opts.order.number }}</span></NuxtLink>
    <header>
      <h1 class="text-2xl font-semibold">{{ $t('cases.newTitle') }}</h1>
      <p class="text-sm text-slate-600">{{ $t('cases.newIntro', { days: opts.report_days }) }}</p>
    </header>

    <p v-if="!opts.can_open" class="card border-warning/30 bg-warning-soft text-sm text-warning">{{ opts.blocked }}</p>

    <form v-else class="space-y-5" @submit.prevent="submit">
      <section class="card space-y-3 text-sm">
        <h2 class="font-semibold">1. {{ $t('cases.whatHappened') }}</h2>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="r in reasons" :key="r.reason" class="flex cursor-pointer gap-2 rounded-lg border p-3" :class="reason === r.reason ? 'border-brand-600 bg-brand-50' : 'border-slate-200'">
            <input v-model="reason" type="radio" name="reason" :value="r.reason" class="mt-1 accent-brand-600">
            <span>
              <span class="font-medium">{{ $t(`cases.reason.${r.reason}`) }}</span>
              <span class="block text-xs text-slate-500">{{ $t(`cases.reasonHelp.${r.reason}`) }}</span>
              <span class="block text-xs text-slate-500">{{ $t('cases.until', { date: formatDate(r.until, locale) }) }}</span>
            </span>
          </label>
        </div>
        <p class="text-xs text-slate-500">{{ $t('cases.reasonsNote') }}</p>
      </section>

      <section v-if="needsItems" class="card space-y-3 text-sm">
        <h2 class="font-semibold">2. {{ $t('cases.whichItems') }}</h2>
        <ul class="divide-y rounded border">
          <li v-for="i in eligibleItems" :key="i.order_item_id" class="flex flex-wrap items-center gap-3 px-3 py-2">
            <label class="flex flex-1 items-center gap-2">
              <input
                type="checkbox"
                class="accent-brand-600"
                :checked="(picked[i.order_item_id] ?? 0) > 0"
                @change="picked[i.order_item_id] = ($event.target as HTMLInputElement).checked ? i.quantity : 0"
              >
              <span>{{ i.part_name }} <span class="text-xs text-slate-500" dir="ltr">· {{ money(i.unit_price) }}</span></span>
            </label>
            <label v-if="i.quantity > 1 && (picked[i.order_item_id] ?? 0) > 0" class="flex items-center gap-1 text-slate-600">
              {{ $t('cases.qty') }}
              <input v-model.number="picked[i.order_item_id]" type="number" min="1" :max="i.quantity" class="input w-20" dir="ltr">
              / {{ i.quantity }}
            </label>
          </li>
        </ul>
      </section>

      <section v-if="reason" class="card space-y-3 text-sm">
        <h2 class="font-semibold">{{ needsItems ? 3 : 2 }}. {{ $t('cases.whatYouWant') }}</h2>
        <div class="flex flex-wrap gap-2">
          <label v-for="r in resolutions" :key="r" class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2" :class="resolution === r ? 'border-brand-600 bg-brand-50' : 'border-slate-200'">
            <input v-model="resolution" type="radio" name="resolution" :value="r" class="accent-brand-600"> {{ $t(`cases.resolution.${r}`) }}
          </label>
        </div>
        <div v-if="resolution === 'partial_refund'">
          <label class="label" for="claim-amount">{{ $t('cases.amount', { max: money(claimed) }) }}</label>
          <input id="claim-amount" v-model="amount" type="number" min="0.01" step="0.01" :max="claimed" class="input w-40" dir="ltr">
        </div>
        <div>
          <label class="label" for="claim-desc">{{ $t('cases.describe') }}</label>
          <textarea id="claim-desc" v-model="description" rows="5" minlength="10" maxlength="2000" class="input" :placeholder="$t('cases.describeHint')" />
        </div>
        <p class="text-xs text-slate-500">{{ $t('cases.photosAfter') }}</p>
      </section>

      <section v-if="opts.return_policy" class="card text-sm">
        <h2 class="font-semibold">{{ $t('cases.returnPolicy') }}</h2>
        <p class="whitespace-pre-line text-slate-600">{{ opts.return_policy }}</p>
      </section>

      <p v-if="firstError" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ firstError }}</p>
      <button class="btn-primary w-full" :disabled="busy || !ready">{{ $t('cases.submit') }}</button>
    </form>
  </div>
</template>
