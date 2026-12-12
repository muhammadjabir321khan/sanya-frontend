<script setup lang="ts">
import type { Availability, InventorySuggestion, PartCondition, Quotation, Rfq, RfqItem } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const id = route.params.id as string
const uid = useId()

const { data: rfq, error: loadError, refresh } = await useAsyncData(`srfq-${id}`, async () => (await api<Rfq>(`/supplier/rfqs/${id}`)).data)
useSeoMeta({ title: () => rfq.value?.reference ?? t('nav.rfqs'), robots: 'noindex' })

const canQuote = computed(() => auth.can('quotations.submit'))
const quotation = computed(() => (rfq.value?.my_quotation && 'items' in rfq.value.my_quotation ? (rfq.value.my_quotation as Quotation) : null))
const isLive = computed(() => quotation.value?.status === 'submitted' || quotation.value?.status === 'revised')
const editable = computed(() => !!rfq.value?.accepting_quotations && canQuote.value && (!quotation.value || ['draft', 'submitted', 'revised'].includes(quotation.value.status)))

const { data: suggestions } = await useAsyncData(
  `srfq-sugg-${id}`,
  async () => (editable.value ? (await api<Record<string, InventorySuggestion[]>>(`/supplier/rfqs/${id}/suggestions`)).data : {}),
  { default: () => ({}) as Record<string, InventorySuggestion[]> },
)

// ---------- quote form ----------
interface Line {
  include: boolean
  listing_id: string | null
  part_name: string
  manufacturer: string
  part_number: string
  condition: PartCondition | ''
  quantity: number
  unit_price: number | null
  availability: Availability
  lead_days: number | null
  warranty_days: number | null
  return_days: number | null
  notes: string
}
const lines = reactive<Record<number, Line>>({})
const form = reactive({ delivery_days: null as number | null, valid_until: '', payment_terms: '', notes: '' })

function resetForm() {
  const q = quotation.value
  const validDefault = new Date(Date.now() + (rfq.value?.quotation_validity_days ?? 7) * 86400000).toISOString().slice(0, 10)
  Object.assign(form, { delivery_days: q?.delivery_days ?? 1, valid_until: q?.valid_until ?? validDefault, payment_terms: q?.payment_terms ?? '', notes: q?.notes ?? '' })
  for (const item of rfq.value?.items ?? []) {
    const existing = q?.items?.find((i) => i.rfq_item_id === item.id)
    lines[item.id] = existing
      ? {
          include: true, listing_id: existing.listing_id, part_name: existing.part_name, manufacturer: existing.manufacturer ?? '', part_number: existing.part_number ?? '',
          condition: existing.condition, quantity: existing.quantity, unit_price: Number(existing.unit_price), availability: existing.availability,
          lead_days: existing.lead_days, warranty_days: existing.warranty_days, return_days: existing.return_days ?? null, notes: existing.notes ?? '',
        }
      : {
          include: !q, listing_id: null, part_name: item.name, manufacturer: '', part_number: item.oem_number ?? '',
          condition: item.conditions.length === 1 ? item.conditions[0]! : '', quantity: item.quantity, unit_price: null,
          availability: 'in_stock', lead_days: null, warranty_days: null, return_days: null, notes: '',
        }
  }
}
resetForm()

function allowedConditions(item: RfqItem): PartCondition[] {
  return item.conditions.length ? item.conditions : [...PART_CONDITIONS]
}
function useListing(item: RfqItem, s: InventorySuggestion) {
  const line = lines[item.id]!
  Object.assign(line, {
    include: true, listing_id: s.id, part_name: s.title, manufacturer: s.brand ?? '', part_number: s.oem_number ?? line.part_number,
    condition: allowedConditions(item).includes(s.condition) ? s.condition : line.condition, unit_price: Number(s.price),
    availability: s.stock_qty >= item.quantity ? 'in_stock' : 'on_order', warranty_days: s.warranty_days, return_days: s.return_days ?? null,
  })
}
const total = computed(() =>
  Object.values(lines).filter((l) => l.include).reduce((sum, l) => sum + (l.unit_price ?? 0) * (l.quantity || 0), 0),
)

const error = ref<ApiError | null>(null)
const busy = ref('')
const notice = ref('')
const itemErr = (rfqItemId: number, field: string) => {
  const index = Object.entries(lines).filter(([, l]) => l.include).findIndex(([k]) => Number(k) === rfqItemId)
  return index >= 0 ? error.value?.first(`items.${index}.${field}`) : undefined
}

async function save(submit: boolean) {
  if (submit && !confirm(isLive.value ? t('quote.confirmRevise') : t('quote.confirmSend'))) return
  busy.value = submit ? 'send' : 'draft'
  error.value = null
  notice.value = ''
  try {
    const res = await api<Rfq>(`/supplier/rfqs/${id}/quotation`, {
      method: 'POST',
      body: {
        submit,
        delivery_days: form.delivery_days,
        valid_until: form.valid_until || null,
        payment_terms: form.payment_terms || null,
        notes: form.notes || null,
        items: Object.entries(lines).filter(([, l]) => l.include).map(([rfqItemId, l]) => ({
          rfq_item_id: Number(rfqItemId), listing_id: l.listing_id, part_name: l.part_name || null, manufacturer: l.manufacturer || null,
          part_number: l.part_number || null, condition: l.condition || null, quantity: l.quantity, unit_price: l.unit_price,
          availability: l.availability, lead_days: l.availability === 'on_order' ? l.lead_days : null, warranty_days: l.warranty_days, return_days: l.return_days, notes: l.notes || null,
        })),
      },
    })
    rfq.value = res.data
    notice.value = res.message
    resetForm()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = ''
  }
}

function onNegotiated(data: unknown) {
  rfq.value = data as Rfq
  resetForm()
}

async function withdraw() {
  if (!confirm(t('quote.confirmWithdraw'))) return
  busy.value = 'withdraw'
  try {
    rfq.value = (await api<Rfq>(`/supplier/rfqs/${id}/quotation/withdraw`, { method: 'POST' })).data
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = ''
  }
}

const declining = ref(false)
const declineReason = ref('')
async function decline() {
  busy.value = 'decline'
  try {
    rfq.value = (await api<Rfq>(`/supplier/rfqs/${id}/decline`, { method: 'POST', body: { reason: declineReason.value || null } })).data
    declining.value = false
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = ''
  }
}
const generalError = computed(() => {
  if (!error.value) return ''
  const keys = Object.keys(error.value.errors ?? {})
  return keys.some((k) => k.startsWith('items.') || ['delivery_days', 'valid_until'].includes(k)) ? t('quote.fixErrors') : (error.value.first(keys[0] ?? '') ?? error.value.message)
})
</script>

<template>
  <div class="max-w-5xl space-y-5">
    <NuxtLink v-if="!auth.limited" to="/supplier/rfqs" class="text-sm text-brand-700 hover:underline">‹ {{ $t('nav.rfqs') }}</NuxtLink>
    <p v-if="loadError" class="card text-sm text-slate-600">{{ $t('rfq.notFound') }}</p>

    <template v-else-if="rfq">
      <div class="flex flex-wrap items-start gap-3">
        <div class="min-w-0 flex-1">
          <p class="font-mono text-sm text-slate-500">{{ rfq.reference }}</p>
          <h1 class="text-2xl font-semibold">{{ rfq.title }}</h1>
          <p class="text-sm text-slate-600">
            <template v-if="rfq.accepting_quotations">{{ $t('rfq.closes', { when: relativeTime(rfq.expires_at, locale) }) }}</template>
            <template v-else>{{ $t('quote.notAccepting') }}</template>
          </p>
        </div>
        <span v-if="quotation" class="rounded-full px-3 py-1 text-sm" :class="quotationStatusClass(quotation.status)">{{ $t(`quote.statuses.${quotation.status}`) }}</span>
        <span v-else-if="rfq.match?.status === 'declined'" class="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">{{ $t('rfq.matchStatus.declined') }}</span>
        <MessageButton v-if="!auth.limited" about="rfq" :id="id" side="supplier" :label="rfq.reference ?? undefined" variant="ghost" class="text-sm" />
      </div>

      <div class="grid gap-4 md:grid-cols-3">
        <section class="card space-y-1 text-sm">
          <h2 class="font-semibold">{{ $t('rfq.vehicle') }}</h2>
          <p>{{ rfq.vehicle.label || '—' }}</p>
          <p v-if="rfq.vehicle.vin" class="font-mono text-xs text-slate-500">{{ rfq.vehicle.vin }}</p>
        </section>
        <section class="card space-y-1 text-sm">
          <h2 class="font-semibold">{{ $t('quote.delivery') }}</h2>
          <p>{{ rfq.delivery_area ? $t(`area.${rfq.delivery_area}`) : '—' }}, {{ $t(`emirates.${rfq.delivery_emirate}`) }}</p>
          <p v-if="rfq.needed_by" class="text-slate-500">{{ $t('rfq.neededBy') }}: {{ rfq.needed_by }}</p>
          <p class="text-xs text-slate-400">{{ $t('quote.buyerHidden') }}</p>
        </section>
        <section v-if="rfq.notes || rfq.photos?.length" class="card space-y-2 text-sm">
          <h2 class="font-semibold">{{ $t('rfq.notes') }}</h2>
          <p v-if="rfq.notes" class="whitespace-pre-line text-slate-600">{{ rfq.notes }}</p>
          <PhotoUploader v-if="rfq.photos?.length" :model-value="rfq.photos" upload-path="" :can-manage="false" :max="0" small />
        </section>
      </div>

      <p v-if="rfq.match?.decline_reason" class="text-sm text-slate-500">{{ $t('quote.youDeclined') }}: {{ rfq.match.decline_reason }}</p>
      <p v-if="quotation?.reject_reason" class="rounded-lg bg-danger-soft p-3 text-sm text-danger">{{ $t('quote.buyerSaid') }}: {{ quotation.reject_reason }}</p>
      <p v-if="quotation?.status === 'accepted'" class="rounded-lg bg-success-soft p-3 text-sm text-success">{{ $t('quote.acceptedNotice') }}</p>

      <NegotiationPanel
        v-if="quotation"
        class="card"
        :quotation="quotation"
        side="supplier"
        :base="`/supplier/rfqs/${id}/quotation`"
        :can-act="canQuote"
        :item-name="(rid: number) => rfq?.items?.find((i) => i.id === rid)?.name ?? ''"
        @done="onNegotiated"
      />

      <!-- Quote form -->
      <form class="space-y-4" novalidate @submit.prevent="save(true)">
        <article v-for="item in rfq.items" :key="item.id" class="card space-y-3" :class="{ 'opacity-60': editable && !lines[item.id]?.include }">
          <header class="flex flex-wrap items-start gap-3">
            <label v-if="editable" class="mt-1 flex items-center">
              <input v-model="lines[item.id]!.include" type="checkbox" class="size-4 accent-brand-600" :aria-label="$t('quote.quoteThis', { name: item.name })">
            </label>
            <div class="min-w-0 flex-1">
              <p class="font-medium">{{ item.quantity }} × {{ item.name }} <span v-if="item.oem_number" class="font-mono text-xs text-slate-500" dir="ltr">{{ item.oem_number }}</span></p>
              <p class="text-xs text-slate-500">
                <template v-if="item.category">{{ item.category.name }} · </template>
                {{ item.conditions.length ? item.conditions.map((c) => $t(`condition.${c}`)).join(' / ') : $t('quote.anyCondition') }}
              </p>
              <p v-if="item.description" class="mt-1 text-sm text-slate-600">{{ item.description }}</p>
            </div>
            <PhotoUploader v-if="item.photos.length" :model-value="item.photos" upload-path="" :can-manage="false" :max="0" small />
          </header>

          <template v-if="editable && lines[item.id]?.include">
            <div v-if="suggestions[item.id]?.length" class="rounded-md bg-slate-50 p-2 text-sm">
              <p class="mb-1 text-xs text-slate-500">{{ $t('quote.fromInventory') }}</p>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="s in suggestions[item.id]"
                  :key="s.id"
                  type="button"
                  class="rounded-md border bg-surface px-2 py-1 text-start text-xs hover:border-brand-600"
                  :class="lines[item.id]!.listing_id === s.id ? 'border-brand-600 ring-1 ring-brand-600' : 'border-slate-200'"
                  @click="useListing(item, s)"
                >
                  <span class="font-medium">{{ s.title }}</span><br>
                  {{ $t(`condition.${s.condition}`) }} · {{ formatMoney(s.price, locale) }} · {{ $t('quote.inStockN', { n: s.stock_qty }) }}
                </button>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-4">
              <div class="sm:col-span-2">
                <label class="label" :for="`${uid}-pn${item.id}`">{{ $t('quote.partOffered') }}</label>
                <input :id="`${uid}-pn${item.id}`" v-model="lines[item.id]!.part_name" class="input" maxlength="150">
              </div>
              <div>
                <label class="label" :for="`${uid}-mf${item.id}`">{{ $t('quote.manufacturer') }}</label>
                <input :id="`${uid}-mf${item.id}`" v-model="lines[item.id]!.manufacturer" class="input" maxlength="80">
              </div>
              <div>
                <label class="label" :for="`${uid}-no${item.id}`">{{ $t('quote.partNumber') }}</label>
                <input :id="`${uid}-no${item.id}`" v-model="lines[item.id]!.part_number" class="input font-mono" maxlength="60" dir="ltr">
              </div>
              <div>
                <label class="label" :for="`${uid}-cd${item.id}`">{{ $t('inventory.condition') }}</label>
                <select :id="`${uid}-cd${item.id}`" v-model="lines[item.id]!.condition" class="input">
                  <option value="" disabled>{{ $t('vehicles.choose') }}</option>
                  <option v-for="c in allowedConditions(item)" :key="c" :value="c">{{ $t(`condition.${c}`) }}</option>
                </select>
                <p v-if="itemErr(item.id, 'condition')" class="field-error">{{ itemErr(item.id, 'condition') }}</p>
              </div>
              <div>
                <label class="label" :for="`${uid}-qt${item.id}`">{{ $t('rfq.quantity') }}</label>
                <input :id="`${uid}-qt${item.id}`" v-model.number="lines[item.id]!.quantity" type="number" min="1" :max="item.quantity" class="input">
                <p v-if="itemErr(item.id, 'quantity')" class="field-error">{{ itemErr(item.id, 'quantity') }}</p>
              </div>
              <div>
                <label class="label" :for="`${uid}-pr${item.id}`">{{ $t('rfq.unitPrice') }} (AED)</label>
                <input :id="`${uid}-pr${item.id}`" v-model.number="lines[item.id]!.unit_price" type="number" min="0.01" step="0.01" class="input" dir="ltr">
                <p v-if="itemErr(item.id, 'unit_price')" class="field-error">{{ itemErr(item.id, 'unit_price') }}</p>
              </div>
              <div>
                <label class="label" :for="`${uid}-wr${item.id}`">{{ $t('inventory.warrantyDays') }}</label>
                <input :id="`${uid}-wr${item.id}`" v-model.number="lines[item.id]!.warranty_days" type="number" min="0" max="1825" class="input">
              </div>
              <div>
                <label class="label" :for="`${uid}-rd${item.id}`">{{ $t('inventory.returnDays') }}</label>
                <input :id="`${uid}-rd${item.id}`" v-model.number="lines[item.id]!.return_days" type="number" min="0" max="365" class="input">
              </div>
              <div>
                <label class="label" :for="`${uid}-av${item.id}`">{{ $t('quote.availability') }}</label>
                <select :id="`${uid}-av${item.id}`" v-model="lines[item.id]!.availability" class="input">
                  <option value="in_stock">{{ $t('rfq.inStock') }}</option>
                  <option value="on_order">{{ $t('quote.onOrderOption') }}</option>
                </select>
              </div>
              <div v-if="lines[item.id]!.availability === 'on_order'">
                <label class="label" :for="`${uid}-ld${item.id}`">{{ $t('quote.leadDays') }}</label>
                <input :id="`${uid}-ld${item.id}`" v-model.number="lines[item.id]!.lead_days" type="number" min="1" max="60" class="input">
                <p v-if="itemErr(item.id, 'lead_days')" class="field-error">{{ itemErr(item.id, 'lead_days') }}</p>
              </div>
              <div class="sm:col-span-2">
                <label class="label" :for="`${uid}-nt${item.id}`">{{ $t('quote.lineNotes') }}</label>
                <input :id="`${uid}-nt${item.id}`" v-model="lines[item.id]!.notes" class="input" maxlength="500">
              </div>
            </div>
            <div v-if="quotation?.items?.find((i) => i.rfq_item_id === item.id)">
              <p class="label">{{ $t('quote.photosOfPart') }}</p>
              <PhotoUploader
                v-model="quotation.items!.find((i) => i.rfq_item_id === item.id)!.photos"
                :upload-path="`/supplier/rfqs/${id}/quotation/items/${item.id}/photos`"
                :delete-path="(p) => `/supplier/rfqs/${id}/quotation/photos/${p.id}`"
                :can-manage="true"
                :max="4 - (quotation.items!.find((i) => i.rfq_item_id === item.id)!.photos.length)"
                small
              />
            </div>
            <p v-else class="text-xs text-slate-500">{{ $t('quote.photosAfterSave') }}</p>
          </template>

          <!-- read-only line -->
          <template v-else-if="quotation?.items?.find((i) => i.rfq_item_id === item.id)">
            <div v-for="line in [quotation.items!.find((i) => i.rfq_item_id === item.id)!]" :key="line.id" class="rounded-md bg-slate-50 p-2 text-sm">
              <p class="font-medium">
                {{ line.part_name }}
                <span v-if="line.accepted" class="ms-1 rounded bg-success-soft px-1.5 text-xs text-success">{{ $t('rfq.accepted') }}</span>
              </p>
              <p class="text-xs text-slate-500">
                {{ $t(`condition.${line.condition}`) }} · {{ line.quantity }} × {{ formatMoney(line.unit_price, locale) }} =
                <strong>{{ formatMoney(line.line_total, locale) }}</strong>
              </p>
              <PhotoUploader v-if="line.photos.length" :model-value="line.photos" upload-path="" :can-manage="false" :max="0" small class="mt-1" />
            </div>
          </template>
        </article>

        <section v-if="editable" class="card grid gap-3 sm:grid-cols-4">
          <div>
            <label class="label" :for="`${uid}-dd`">{{ $t('quote.deliveryDays') }}</label>
            <input :id="`${uid}-dd`" v-model.number="form.delivery_days" type="number" min="0" max="60" class="input">
            <p class="mt-1 text-xs text-slate-500">{{ $t('quote.deliveryDaysHelp') }}</p>
          </div>
          <div>
            <label class="label" :for="`${uid}-vu`">{{ $t('quote.validUntil') }}</label>
            <input :id="`${uid}-vu`" v-model="form.valid_until" type="date" class="input">
            <p v-if="error?.first('valid_until')" class="field-error">{{ error.first('valid_until') }}</p>
          </div>
          <div class="sm:col-span-2">
            <label class="label" :for="`${uid}-pt`">{{ $t('rfq.paymentTerms') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <input :id="`${uid}-pt`" v-model="form.payment_terms" class="input" maxlength="200" :placeholder="$t('quote.paymentTermsPlaceholder')">
          </div>
          <div class="sm:col-span-4">
            <label class="label" :for="`${uid}-qn`">{{ $t('quote.notesToBuyer') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <textarea :id="`${uid}-qn`" v-model="form.notes" class="input" rows="2" maxlength="2000" />
          </div>
        </section>

        <div v-if="editable" class="card sticky bottom-2 flex flex-wrap items-center gap-3 shadow-md">
          <div class="flex-1">
            <p class="text-xs text-slate-500">{{ $t('quote.total') }}</p>
            <p class="text-xl font-semibold tabular-nums">{{ formatMoney(total, locale) }}</p>
          </div>
          <p v-if="notice" class="text-sm text-success">{{ notice }}</p>
          <button v-if="!isLive" type="button" class="btn-ghost" :disabled="!!busy" @click="save(false)">{{ busy === 'draft' ? $t('common.loading') : $t('quote.saveDraft') }}</button>
          <button type="submit" class="btn-primary" :disabled="!!busy">{{ busy === 'send' ? $t('common.loading') : isLive ? $t('quote.sendRevision') : $t('quote.send') }}</button>
          <p v-if="generalError" class="field-error w-full">{{ generalError }}</p>
          <PlanLimitNotice :error="error" class="w-full" />
        </div>
      </form>

      <div v-if="canQuote && rfq.accepting_quotations" class="flex flex-wrap gap-2">
        <button v-if="isLive" type="button" class="btn-ghost text-danger" :disabled="!!busy" @click="withdraw">{{ $t('quote.withdraw') }}</button>
        <template v-if="!isLive && rfq.match?.status !== 'declined'">
          <button v-if="!declining" type="button" class="btn-ghost" @click="declining = true">{{ $t('quote.decline') }}</button>
          <form v-else class="flex flex-1 flex-wrap gap-2" @submit.prevent="decline">
            <input v-model="declineReason" class="input min-w-48 flex-1" maxlength="300" :placeholder="$t('quote.declinePlaceholder')" :aria-label="$t('quote.declineReason')">
            <button type="submit" class="btn-ghost" :disabled="!!busy">{{ $t('quote.decline') }}</button>
            <button type="button" class="btn-ghost" @click="declining = false">{{ $t('common.cancel') }}</button>
          </form>
        </template>
      </div>

      <details v-if="quotation?.revisions && quotation.revisions.length > 1" class="card text-sm">
        <summary class="cursor-pointer font-medium">{{ $t('quote.revisions', { n: quotation.revisions.length }) }}</summary>
        <ul class="mt-2 space-y-1">
          <li v-for="r in quotation.revisions" :key="r.revision" class="flex justify-between">
            <span>{{ $t('rfq.revisionN', { n: r.revision }) }} · {{ formatDate(r.created_at, locale) }}</span>
            <span class="tabular-nums">{{ formatMoney(String(r.snapshot.total_amount ?? 0), locale) }}</span>
          </li>
        </ul>
      </details>
    </template>
  </div>
</template>
