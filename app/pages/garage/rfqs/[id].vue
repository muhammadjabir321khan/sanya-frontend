<script setup lang="ts">
import type { Quotation, QuotationItem, Rfq } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const id = route.params.id as string

const { data: rfq, error: loadError, refresh } = await useAsyncData(`rfq-${id}`, async () => (await api<Rfq>(`/rfqs/${id}`)).data)
useSeoMeta({ title: () => rfq.value?.reference ?? t('rfq.statuses.draft'), robots: 'noindex' })

const canEdit = computed(() => auth.can('rfqs.create'))
const canDecide = computed(() => auth.can('quotations.accept'))
const isDraft = computed(() => rfq.value?.status === 'draft')

// ---------- quotations ----------
const sort = ref<'price' | 'delivery' | 'rating' | 'recent'>('price')
const { data: quotations, refresh: refreshQuotes } = await useAsyncData(
  `rfq-quotes-${id}`,
  async () => (!isDraft.value && auth.can('quotations.view') ? (await api<Quotation[]>(`/rfqs/${id}/quotations`, { query: { sort: sort.value } })).data : []),
  { watch: [sort], default: () => [] as Quotation[] },
)

const live = computed(() => quotations.value.filter((q) => q.status === 'submitted' || q.status === 'revised' || q.status === 'accepted'))
const past = computed(() => quotations.value.filter((q) => !live.value.includes(q)))
const acceptedItemIds = computed(() => new Set(quotations.value.flatMap((q) => q.items ?? []).filter((i) => i.accepted).map((i) => i.rfq_item_id)))

/** Lowest unit price per requested item across live offers, to highlight the best deal. */
const bestPrice = computed(() => {
  const best = new Map<number, number>()
  for (const q of live.value) for (const i of q.items ?? []) {
    const p = Number(i.unit_price)
    if (!best.has(i.rfq_item_id) || p < best.get(i.rfq_item_id)!) best.set(i.rfq_item_id, p)
  }
  return best
})
const itemName = (rfqItemId: number) => rfq.value?.items?.find((i) => i.id === rfqItemId)?.name ?? ''
const isOpenForDecision = computed(() => !!rfq.value && !['accepted', 'converted', 'cancelled', 'draft'].includes(rfq.value.status))

// Per-quotation selection of items to accept (partial acceptance).
const selection = reactive<Record<string, number[]>>({})
function selectable(q: Quotation): QuotationItem[] {
  return (q.items ?? []).filter((i) => !i.accepted && !acceptedItemIds.value.has(i.rfq_item_id))
}
function selected(q: Quotation): number[] {
  return selection[q.id] ??= selectable(q).map((i) => i.rfq_item_id)
}
function toggle(q: Quotation, rfqItemId: number) {
  const s = selected(q)
  selection[q.id] = s.includes(rfqItemId) ? s.filter((x) => x !== rfqItemId) : [...s, rfqItemId]
}

const busy = ref('')
const actionError = ref('')
async function act(key: string, fn: () => Promise<unknown>) {
  busy.value = key
  actionError.value = ''
  try {
    await fn()
    await Promise.all([refresh(), refreshQuotes()])
    for (const k of Object.keys(selection)) delete selection[k]
  } catch (e) {
    const err = e as ApiError
    actionError.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = ''
  }
}

function accept(q: Quotation) {
  const ids = selected(q)
  if (!ids.length) return
  const all = ids.length === selectable(q).length
  const msg = all ? t('rfq.confirmAccept', { supplier: q.supplier?.name }) : t('rfq.confirmAcceptSome', { n: ids.length, supplier: q.supplier?.name })
  if (!confirm(msg)) return
  act(`accept-${q.id}`, () => api(`/rfqs/${id}/quotations/${q.id}/accept`, { method: 'POST', body: { item_ids: ids } }))
}
const rejecting = ref<string | null>(null)
const rejectReason = ref('')
function reject(q: Quotation) {
  act(`reject-${q.id}`, () => api(`/rfqs/${id}/quotations/${q.id}/reject`, { method: 'POST', body: { reason: rejectReason.value || null } })).then(() => {
    rejecting.value = null
    rejectReason.value = ''
  })
}
function closeRequest() {
  if (confirm(t('rfq.confirmClose'))) act('close', () => api(`/rfqs/${id}/close`, { method: 'POST' }))
}

// ---------- RFQ actions ----------
function submit() {
  act('submit', () => api(`/rfqs/${id}/submit`, { method: 'POST' }))
}
async function remove() {
  if (!confirm(t('rfq.confirmDelete'))) return
  await act('delete', () => api(`/rfqs/${id}`, { method: 'DELETE' }))
  if (!actionError.value) navigateTo('/garage/rfqs')
}
const cancelling = ref(false)
const cancelReason = ref('')
function cancel() {
  act('cancel', () => api(`/rfqs/${id}/cancel`, { method: 'POST', body: { reason: cancelReason.value || null } })).then(() => (cancelling.value = false))
}
function extend() {
  act('extend', () => api(`/rfqs/${id}/extend`, { method: 'POST' }))
}
function reopen() {
  act('reopen', () => api(`/rfqs/${id}/reopen`, { method: 'POST' }))
}

const photoSlots = computed(() => {
  if (!rfq.value) return 0
  const used = (rfq.value.photos?.length ?? 0) + (rfq.value.items ?? []).reduce((n, i) => n + i.photos.length, 0)
  return Math.max(0, (rfq.value.max_photos ?? 10) - used)
})
const canAddPhotos = computed(() => canEdit.value && !!rfq.value && (isDraft.value || !!rfq.value.can?.cancel))

// Matching runs in the background: poll briefly while it does.
let poll: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  poll = setInterval(() => rfq.value?.status === 'matching' && refresh(), 4000)
})
onBeforeUnmount(() => clearInterval(poll))
</script>

<template>
  <div class="max-w-5xl space-y-5">
    <NuxtLink to="/garage/rfqs" class="text-sm text-brand-700 hover:underline">‹ {{ $t('nav.rfqs') }}</NuxtLink>

    <p v-if="loadError" class="card text-sm text-slate-600">{{ $t('rfq.notFound') }}</p>

    <template v-else-if="rfq">
      <!-- ===== Draft: edit, photos, send ===== -->
      <template v-if="isDraft">
        <div>
          <h1 class="text-2xl font-semibold">{{ $t('rfq.editDraft') }}</h1>
          <p class="text-sm text-slate-600">{{ $t('rfq.draftIntro') }}</p>
        </div>

        <RfqForm v-if="canEdit" :key="rfq.id + rfq.items?.length" :rfq="rfq" @saved="refresh()" />

        <section class="card space-y-4">
          <div>
            <h2 class="font-semibold">{{ $t('rfq.photos') }}</h2>
            <p class="text-sm text-slate-500">{{ $t('rfq.photosHelp', { max: rfq.max_photos }) }}</p>
          </div>
          <div>
            <p class="label">{{ $t('rfq.generalPhotos') }}</p>
            <PhotoUploader
              v-model="rfq.photos!"
              :upload-path="`/rfqs/${id}/photos`"
              :delete-path="(p) => `/rfqs/${id}/photos/${p.id}`"
              :can-manage="canEdit"
              :max="photoSlots"
            />
          </div>
          <div v-for="item in rfq.items" :key="item.id">
            <p class="label">{{ item.quantity }} × {{ item.name }}</p>
            <PhotoUploader
              v-model="item.photos"
              :upload-path="`/rfqs/${id}/photos`"
              :delete-path="(p) => `/rfqs/${id}/photos/${p.id}`"
              :extra="{ item_id: item.id }"
              :can-manage="canEdit"
              :max="photoSlots"
              small
            />
          </div>
        </section>

        <div v-if="canEdit" class="card flex flex-wrap items-center gap-3">
          <div class="flex-1">
            <p class="font-medium">{{ $t('rfq.readyToSend') }}</p>
            <p class="text-sm text-slate-500">{{ $t('rfq.sendHelp', { n: rfq.expiry_days }) }}</p>
          </div>
          <SaveAsTemplate :rfq-id="rfq.id" :default-name="rfq.items?.[0]?.name ?? ''" />
          <button type="button" class="btn-ghost text-danger" :disabled="!!busy" @click="remove">{{ $t('common.delete') }}</button>
          <button type="button" class="btn-primary" :disabled="!!busy" @click="submit">{{ busy === 'submit' ? $t('common.loading') : $t('rfq.send') }}</button>
          <p v-if="actionError" class="field-error w-full">{{ actionError }}</p>
        </div>
      </template>

      <!-- ===== Sent: status, quotations, decisions ===== -->
      <template v-else>
        <div class="flex flex-wrap items-start gap-3">
          <div class="min-w-0 flex-1">
            <p class="font-mono text-sm text-slate-500">{{ rfq.reference }}</p>
            <h1 class="text-2xl font-semibold">{{ rfq.title }}</h1>
            <p class="text-sm text-slate-600">
              <template v-if="rfq.status === 'matching'">{{ $t('rfq.matchingNow') }}</template>
              <template v-else-if="rfq.can?.extend || rfq.status === 'awaiting_quotations' || rfq.status === 'partially_quoted' || rfq.status === 'quoted'">
                {{ $t('rfq.closes', { when: relativeTime(rfq.expires_at, locale) }) }} · {{ $t('rfq.sentTo', { n: rfq.matches_count ?? 0 }, rfq.matches_count ?? 0) }}
              </template>
              <template v-else-if="rfq.closed_at">{{ $t('rfq.closedOn', { when: formatDate(rfq.closed_at, locale) }) }}</template>
            </p>
          </div>
          <span class="rounded-full px-3 py-1 text-sm" :class="rfqStatusClass(rfq.status)">{{ $t(`rfq.statuses.${rfq.status}`) }}</span>
        </div>

        <div v-if="canEdit" class="flex flex-wrap gap-2">
          <button v-if="rfq.can?.extend" type="button" class="btn-ghost" :disabled="!!busy" @click="extend">{{ $t('rfq.extend') }}</button>
          <button v-if="rfq.can?.reopen" type="button" class="btn-primary" :disabled="!!busy" @click="reopen">{{ $t('rfq.reopen') }}</button>
          <button v-if="rfq.can?.cancel && !cancelling" type="button" class="btn-ghost text-danger" @click="cancelling = true">{{ $t('rfq.cancel') }}</button>
          <SaveAsTemplate :rfq-id="rfq.id" :default-name="rfq.title ?? ''" />
        </div>
        <form v-if="cancelling" class="card flex flex-wrap items-end gap-2" @submit.prevent="cancel">
          <div class="min-w-64 flex-1">
            <label class="label" for="cancel-reason">{{ $t('rfq.cancelReason') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <input id="cancel-reason" v-model="cancelReason" class="input" maxlength="300">
          </div>
          <button type="submit" class="btn-primary bg-rose-600 hover:bg-rose-700" :disabled="!!busy">{{ $t('rfq.cancelConfirm') }}</button>
          <button type="button" class="btn-ghost" @click="cancelling = false">{{ $t('common.cancel') }}</button>
        </form>
        <p v-if="rfq.cancel_reason" class="text-sm text-slate-600">{{ $t('rfq.cancelReason') }}: {{ rfq.cancel_reason }}</p>
        <p v-if="actionError" class="rounded-lg bg-danger-soft p-3 text-sm text-danger">{{ actionError }}</p>

        <!-- Quotations -->
        <section class="space-y-3">
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="text-lg font-semibold">{{ $t('rfq.quotations') }} <span class="text-slate-400">({{ live.length }})</span></h2>
            <label class="ms-auto flex items-center gap-2 text-sm">
              {{ $t('rfq.sortBy') }}
              <select v-model="sort" class="input w-auto py-1">
                <option value="price">{{ $t('rfq.sort.price') }}</option>
                <option value="delivery">{{ $t('rfq.sort.delivery') }}</option>
                <option value="rating">{{ $t('rfq.sort.rating') }}</option>
                <option value="recent">{{ $t('rfq.sort.recent') }}</option>
              </select>
            </label>
          </div>

          <div v-if="canDecide && isOpenForDecision && acceptedItemIds.size" class="flex flex-wrap items-center gap-3 rounded-lg border border-success/30 bg-success-soft p-3 text-sm text-success">
            <p class="flex-1">{{ $t('rfq.partlyAccepted', { n: acceptedItemIds.size, total: rfq.items?.length ?? 0 }) }}</p>
            <button type="button" class="btn-ghost" :disabled="!!busy" @click="closeRequest">{{ $t('rfq.closeRequest') }}</button>
          </div>

          <p v-if="!live.length" class="card text-sm text-slate-600">
            {{ rfq.status === 'matching' || rfq.status === 'awaiting_quotations' ? $t('rfq.waitingForQuotes') : $t('rfq.noQuotes') }}
          </p>

          <article v-for="q in live" :key="q.id" class="card space-y-3" :class="{ 'ring-2 ring-success-dot': q.status === 'accepted' }">
            <header class="flex flex-wrap items-start gap-3">
              <div class="min-w-0 flex-1">
                <NuxtLink :to="`/suppliers/${q.supplier?.slug}`" class="font-semibold hover:underline" target="_blank">{{ q.supplier?.name }}</NuxtLink>
                <SupplierBadges v-if="q.supplier?.badges?.length" :badges="q.supplier.badges" class="my-1" />
                <p class="text-xs text-slate-500">
                  <template v-if="q.supplier?.rating_count"><span class="text-warning">★</span> {{ Number(q.supplier.rating).toFixed(1) }} ({{ q.supplier.rating_count }}) · </template>
                  <template v-else>{{ $t('review.noRatings') }} · </template>
                  <template v-if="q.supplier?.area">{{ $t(`area.${q.supplier.area}`) }} · </template>
                  <template v-if="q.supplier?.quote_rate !== null && q.supplier?.quote_rate !== undefined">{{ $t('rfq.quoteRate', { n: Math.round(q.supplier.quote_rate * 100) }) }} · </template>
                  {{ $t('rfq.validUntil', { date: q.valid_until }) }}
                  <template v-if="q.revision > 1"> · {{ $t('rfq.revisionN', { n: q.revision }) }}</template>
                </p>
              </div>
              <div class="text-end">
                <p class="text-xl font-semibold tabular-nums">{{ formatMoney(q.total_amount, locale) }}</p>
                <p class="text-xs text-slate-500">{{ q.delivery_days !== null ? $t('rfq.deliveryIn', { n: q.delivery_days }, q.delivery_days) : $t('rfq.deliveryUnknown') }}</p>
              </div>
              <span class="rounded-full px-2 py-0.5 text-xs" :class="quotationStatusClass(q.status)">{{ $t(`quote.statuses.${q.status}`) }}</span>
              <MessageButton about="quotation" :id="q.id" :label="rfq?.reference ?? undefined" :to="q.supplier?.name" variant="ghost" class="w-full text-sm sm:w-auto" />
            </header>

            <div class="overflow-x-auto">
              <table class="dt dt-compact">
                <thead>
                  <tr>
                    <th v-if="canDecide && isOpenForDecision" class="w-8" />
                    <th class="text-start">{{ $t('rfq.requested') }}</th>
                    <th class="text-start">{{ $t('rfq.offered') }}</th>
                    <th class="text-end">{{ $t('rfq.unitPrice') }}</th>
                    <th class="text-end">{{ $t('rfq.lineTotal') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="i in q.items" :key="i.id" class="align-top">
                    <td v-if="canDecide && isOpenForDecision">
                      <input
                        v-if="!i.accepted && !acceptedItemIds.has(i.rfq_item_id)"
                        type="checkbox"
                        class="size-4 accent-brand-600"
                        :checked="selected(q).includes(i.rfq_item_id)"
                        :aria-label="$t('rfq.selectItem', { name: itemName(i.rfq_item_id) })"
                        @change="toggle(q, i.rfq_item_id)"
                      >
                    </td>
                    <td class="text-slate-600">{{ itemName(i.rfq_item_id) }}</td>
                    <td>
                      <p class="font-medium">
                        {{ i.part_name }}
                        <span v-if="i.accepted" class="ms-1 rounded bg-success-soft px-1.5 text-xs text-success">{{ $t('rfq.accepted') }}</span>
                        <span v-else-if="acceptedItemIds.has(i.rfq_item_id)" class="ms-1 rounded bg-slate-100 px-1.5 text-xs text-slate-500">{{ $t('rfq.takenElsewhere') }}</span>
                      </p>
                      <p class="text-xs text-slate-500">
                        <span class="rounded px-1" :class="conditionClass(i.condition)">{{ $t(`condition.${i.condition}`) }}</span>
                        <template v-if="i.manufacturer"> · {{ i.manufacturer }}</template>
                        <template v-if="i.part_number"> · <span class="font-mono">{{ i.part_number }}</span></template>
                        · {{ i.availability === 'in_stock' ? $t('rfq.inStock') : $t('rfq.onOrder', { n: i.lead_days ?? '?' }) }}
                        <template v-if="i.warranty_days"> · {{ $t('rfq.warrantyDays', { n: i.warranty_days }) }}</template>
                        · {{ i.return_days ? $t('market.returns', { n: i.return_days }, i.return_days) : $t('market.noReturns') }}
                      </p>
                      <p v-if="i.notes" class="text-xs text-slate-500">{{ i.notes }}</p>
                      <PhotoUploader v-if="i.photos.length" :model-value="i.photos" upload-path="" :can-manage="false" :max="0" small class="mt-1" />
                    </td>
                    <td class="text-end tabular-nums" :class="{ 'font-semibold text-success': live.length > 1 && Number(i.unit_price) === bestPrice.get(i.rfq_item_id) }">
                      {{ i.quantity }} × {{ formatMoney(i.unit_price, locale) }}
                    </td>
                    <td class="text-end tabular-nums">{{ formatMoney(i.line_total, locale) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <NegotiationPanel :quotation="q" side="buyer" :base="`/rfqs/${id}/quotations/${q.id}`" :can-act="canDecide && isOpenForDecision" :item-name="itemName" @done="refreshQuotes()" />

            <p v-if="q.payment_terms || q.notes" class="rounded-md bg-slate-50 p-2 text-sm text-slate-600">
              <template v-if="q.payment_terms">{{ $t('rfq.paymentTerms') }}: {{ q.payment_terms }}<br></template>
              {{ q.notes }}
            </p>

            <div v-if="q.status === 'accepted' && (q.order_id || auth.can('orders.create'))" class="flex flex-wrap items-center gap-3 rounded-lg bg-success-soft p-3 text-sm text-success">
              <NuxtLink v-if="q.order_id" :to="`/garage/orders/${q.order_id}`" class="btn-primary">{{ $t('rfq.viewOrder') }}</NuxtLink>
              <template v-else>
                <p class="flex-1">{{ $t('rfq.orderReady') }}</p>
                <NuxtLink :to="{ path: '/checkout', query: { quotation: q.id } }" class="btn-primary">{{ $t('rfq.placeOrder') }}</NuxtLink>
              </template>
            </div>

            <footer v-if="canDecide && isOpenForDecision && selectable(q).length" class="flex flex-wrap items-center gap-2">
              <button type="button" class="btn-primary" :disabled="!!busy || !selected(q).length" @click="accept(q)">
                {{ selected(q).length === selectable(q).length ? $t('rfq.acceptAll') : $t('rfq.acceptSelected', { n: selected(q).length }) }}
              </button>
              <template v-if="q.status !== 'accepted'">
                <button v-if="rejecting !== q.id" type="button" class="btn-ghost" @click="rejecting = q.id">{{ $t('rfq.reject') }}</button>
                <form v-else class="flex flex-1 flex-wrap gap-2" @submit.prevent="reject(q)">
                  <input v-model="rejectReason" class="input min-w-48 flex-1" maxlength="300" :placeholder="$t('rfq.rejectReasonPlaceholder')" :aria-label="$t('rfq.rejectReason')">
                  <button type="submit" class="btn-ghost text-danger" :disabled="!!busy">{{ $t('rfq.reject') }}</button>
                  <button type="button" class="btn-ghost" @click="rejecting = null">{{ $t('common.cancel') }}</button>
                </form>
              </template>
            </footer>
          </article>

          <details v-if="past.length" class="card">
            <summary class="cursor-pointer text-sm font-medium">{{ $t('rfq.pastQuotes', { n: past.length }) }}</summary>
            <ul class="mt-2 divide-y divide-slate-100 text-sm">
              <li v-for="q in past" :key="q.id" class="flex flex-wrap items-center gap-2 py-2">
                <span class="flex-1">{{ q.supplier?.name }}</span>
                <span class="tabular-nums">{{ formatMoney(q.total_amount, locale) }}</span>
                <span class="rounded-full px-2 py-0.5 text-xs" :class="quotationStatusClass(q.status)">{{ $t(`quote.statuses.${q.status}`) }}</span>
                <span v-if="q.reject_reason" class="w-full text-xs text-slate-500">{{ q.reject_reason }}</span>
              </li>
            </ul>
          </details>
        </section>

        <!-- Request details -->
        <div class="grid gap-4 md:grid-cols-3">
          <section class="card space-y-3 md:col-span-2">
            <h2 class="font-semibold">{{ $t('rfq.parts') }}</h2>
            <ul class="divide-y divide-slate-100">
              <li v-for="item in rfq.items" :key="item.id" class="space-y-1 py-2 text-sm">
                <p class="font-medium">
                  {{ item.quantity }} × {{ item.name }}
                  <span v-if="item.oem_number" class="font-mono text-xs text-slate-500">{{ item.oem_number }}</span>
                </p>
                <p v-if="item.conditions.length" class="text-xs text-slate-500">{{ item.conditions.map((c) => $t(`condition.${c}`)).join(' · ') }}</p>
                <p v-if="item.description" class="text-slate-600">{{ item.description }}</p>
                <PhotoUploader
                  v-model="item.photos"
                  :upload-path="`/rfqs/${id}/photos`"
                  :delete-path="(p) => `/rfqs/${id}/photos/${p.id}`"
                  :extra="{ item_id: item.id }"
                  :can-manage="canAddPhotos"
                  :max="photoSlots"
                  small
                />
              </li>
            </ul>
            <div v-if="rfq.photos?.length || canAddPhotos">
              <p class="label">{{ $t('rfq.generalPhotos') }}</p>
              <PhotoUploader v-model="rfq.photos!" :upload-path="`/rfqs/${id}/photos`" :delete-path="(p) => `/rfqs/${id}/photos/${p.id}`" :can-manage="canAddPhotos" :max="photoSlots" />
            </div>
          </section>

          <aside class="space-y-4">
            <section class="card space-y-1 text-sm">
              <h2 class="font-semibold">{{ $t('rfq.vehicle') }}</h2>
              <p>{{ rfq.vehicle.label || '—' }}</p>
              <p v-if="rfq.vehicle.vin" class="font-mono text-xs text-slate-500">{{ rfq.vehicle.vin }}</p>
              <p class="pt-2 text-slate-500">{{ $t('rfq.deliveryArea') }}: {{ rfq.delivery_area ? $t(`area.${rfq.delivery_area}`) : '—' }}</p>
              <p v-if="rfq.needed_by" class="text-slate-500">{{ $t('rfq.neededBy') }}: {{ rfq.needed_by }}</p>
              <p v-if="rfq.notes" class="whitespace-pre-line pt-2 text-slate-600">{{ rfq.notes }}</p>
            </section>
            <section v-if="rfq.matches?.length" class="card text-sm">
              <h2 class="font-semibold">{{ $t('rfq.suppliersAsked') }}</h2>
              <ul class="mt-2 space-y-1">
                <li v-for="m in rfq.matches" :key="m.supplier.id" class="flex justify-between gap-2">
                  <span class="truncate">{{ m.supplier.name }}</span>
                  <span class="text-xs text-slate-500">{{ $t(`rfq.matchStatus.${m.status}`) }}</span>
                </li>
              </ul>
            </section>
            <section class="card text-sm">
              <h2 class="font-semibold">{{ $t('rfq.history') }}</h2>
              <ol class="mt-2 space-y-1">
                <li v-for="(h, n) in rfq.history" :key="n">
                  {{ $t(`rfq.statuses.${h.to}`) }} <span class="text-xs text-slate-500">· {{ formatDate(h.at, locale) }}</span>
                </li>
              </ol>
            </section>
          </aside>
        </div>
      </template>
    </template>
  </div>
</template>
