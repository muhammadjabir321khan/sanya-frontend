<script setup lang="ts">
import { AlertTriangle, Check, Clock, X } from 'lucide-vue-next'
import type { PurchaseApprovalDetail } from '~/types/api'

/*
 * One purchase waiting for approval (roadmap B1): what was asked for, today's prices and stock,
 * and the requester's checkout details. Approving places the order with the supplier in the
 * requester's name; rejecting closes it with a note. The requester can withdraw it.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const route = useRoute()
const id = route.params.id as string

const { data, error: loadError, refresh } = await useAsyncData(`approval-${id}`, async () => {
  const res = await api<PurchaseApprovalDetail>(`/purchase-approvals/${id}`)
  return { approval: res.data, canApprove: !!res.meta.can_approve }
})
useSeoMeta({ title: () => t('approval.detailTitle'), robots: 'noindex' })
const a = computed(() => data.value?.approval)
const money = (v: string) => formatMoney(v, locale.value)
const changed = computed(() => a.value?.lines.some((l) => l.price_now !== null && Number(l.price_now) !== Number(l.unit_price)) ?? false)
const unavailable = computed(() => a.value?.lines.some((l) => !l.available) ?? false)

const note = ref('')
const busy = ref('')
const failure = ref('')
async function act(kind: 'approve' | 'reject' | 'cancel') {
  if (kind === 'cancel' && !confirm(t('approval.confirmCancel'))) return
  busy.value = kind
  failure.value = ''
  try {
    const res = await api<{ order_id?: string }>(`/purchase-approvals/${id}/${kind}`, { method: 'POST', body: kind === 'cancel' ? {} : { note: note.value.trim() || null } })
    if (kind === 'approve' && res.data.order_id) await navigateTo(`/garage/orders/${res.data.order_id}`)
    else await refresh()
  } catch (e) {
    const err = toApiError(e)
    failure.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-5">
    <NuxtLink to="/garage/approvals" class="text-sm text-brand-700 hover:underline">‹ {{ $t('approval.title') }}</NuxtLink>
    <p v-if="loadError" class="card text-sm text-slate-600">{{ $t('approval.notFound') }}</p>

    <template v-else-if="a">
      <div class="flex flex-wrap items-start gap-3">
        <div class="min-w-0 flex-1">
          <h1 class="text-2xl font-semibold">{{ $t('approval.headline', { name: a.requester?.name ?? '—', supplier: a.supplier.name }) }}</h1>
          <p class="text-sm text-slate-600">
            {{ $t('approval.overLimit', { total: money(a.total), limit: money(a.limit) }) }} · {{ relativeTime(a.created_at, locale) }}
          </p>
        </div>
        <StatusPill :status="a.status" :label="$t(`approval.status.${a.status}`)" />
      </div>

      <p v-if="a.note" class="card text-sm"><span class="font-medium">{{ $t('approval.requesterNote') }}:</span> {{ a.note }}</p>

      <section class="card space-y-3">
        <h2 class="font-semibold">{{ $t('approval.items') }}</h2>
        <p v-if="a.rfq" class="text-sm text-slate-500">
          {{ $t('approval.fromQuotation') }} <NuxtLink :to="`/garage/rfqs/${a.rfq.id}`" class="font-medium text-brand-700 hover:underline">{{ a.rfq.reference }}</NuxtLink>
        </p>
        <table class="dt dt-compact">
          <thead>
            <tr>
              <th class="text-start">{{ $t('approval.col.part') }}</th>
              <th class="text-end">{{ $t('approval.col.qty') }}</th>
              <th class="text-end">{{ $t('approval.col.unit') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(l, i) in a.lines" :key="i">
              <td>
                {{ l.title }}
                <span v-if="!l.available && a.status === 'pending'" class="ms-1 inline-flex items-center gap-1 text-xs font-medium text-danger"><AlertTriangle class="size-3.5" aria-hidden="true" />{{ $t('approval.unavailable') }}</span>
              </td>
              <td class="text-end tabular-nums">{{ l.quantity }}</td>
              <td class="text-end tabular-nums" dir="ltr">
                {{ money(l.unit_price) }}
                <span v-if="a.status === 'pending' && l.price_now !== null && Number(l.price_now) !== Number(l.unit_price)" class="block text-xs text-warning">{{ $t('approval.priceNow', { price: money(l.price_now) }) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="text-end font-semibold tabular-nums" dir="ltr">{{ $t('approval.estimate') }} {{ money(a.total) }}</p>
        <p v-if="changed && a.status === 'pending'" class="text-xs text-warning">{{ $t('approval.pricesChanged') }}</p>
      </section>

      <section class="card grid gap-2 text-sm sm:grid-cols-2">
        <p><span class="text-slate-500">{{ $t('approval.delivery') }}:</span> {{ a.checkout.delivery_method ? $t(`checkout.${a.checkout.delivery_method}`) : '—' }}<template v-if="a.checkout.delivery_address"> · {{ a.checkout.delivery_address }}</template></p>
        <p><span class="text-slate-500">{{ $t('approval.payment') }}:</span> {{ a.checkout.payment_method ? $t(`checkout.${a.checkout.payment_method}`) : '—' }}</p>
        <p v-if="a.checkout.po_number"><span class="text-slate-500">{{ $t('approval.po') }}:</span> <span class="font-mono" dir="ltr">{{ a.checkout.po_number }}</span></p>
        <p v-if="a.checkout.vin || a.checkout.vehicle_label"><span class="text-slate-500">{{ $t('approval.vehicle') }}:</span> {{ a.checkout.vehicle_label ?? a.checkout.vin }}</p>
        <p v-if="a.checkout.notes" class="sm:col-span-2"><span class="text-slate-500">{{ $t('approval.supplierNotes') }}:</span> {{ a.checkout.notes }}</p>
      </section>

      <!-- Decision -->
      <section v-if="a.status === 'pending'" class="card space-y-3">
        <p class="flex items-center gap-2 text-sm text-slate-600"><Clock class="size-4" aria-hidden="true" />{{ $t('approval.expires', { when: relativeTime(a.expires_at, locale) }) }}</p>
        <template v-if="data?.canApprove && !a.mine">
          <label class="label" for="decision-note">{{ $t('approval.decisionNote') }} <span class="font-normal text-slate-400">({{ $t('common.optional') }})</span></label>
          <textarea id="decision-note" v-model="note" class="input" rows="2" maxlength="500" />
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-primary" :disabled="!!busy || unavailable" @click="act('approve')"><Check class="size-4" aria-hidden="true" />{{ busy === 'approve' ? $t('common.loading') : $t('approval.approve') }}</button>
            <button type="button" class="btn-ghost text-danger" :disabled="!!busy" @click="act('reject')"><X class="size-4" aria-hidden="true" />{{ $t('approval.reject') }}</button>
          </div>
          <p class="text-xs text-slate-500">{{ $t('approval.approveHelp') }}</p>
        </template>
        <p v-else-if="a.mine" class="text-sm text-slate-600">{{ $t('approval.waiting') }}</p>
        <button v-if="a.mine" type="button" class="btn-ghost" :disabled="!!busy" @click="act('cancel')">{{ $t('approval.withdraw') }}</button>
        <p v-if="failure" class="field-error" role="alert">{{ failure }}</p>
      </section>
      <section v-else class="card text-sm">
        <p>
          {{ $t(`approval.outcome.${a.status}`, { name: a.decided_by ?? '' }) }}
          <template v-if="a.decided_at"> · {{ formatDate(a.decided_at, locale) }}</template>
        </p>
        <p v-if="a.decision_note" class="mt-1"><span class="font-medium">{{ $t('approval.decisionNote') }}:</span> {{ a.decision_note }}</p>
        <NuxtLink v-if="a.order" :to="`/garage/orders/${a.order.id}`" class="mt-2 inline-block font-medium text-brand-700 hover:underline">{{ $t('approval.openOrder', { number: a.order.number }) }}</NuxtLink>
      </section>
    </template>
  </div>
</template>
