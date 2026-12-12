<script setup lang="ts">
import { ArrowLeft, Check, ClipboardList, Copy, ExternalLink, MessageCircle, Pencil, ShoppingCart, Trash2, X } from 'lucide-vue-next'
import type { BuyAgainResult, RepairEstimate } from '~/types/api'

// One repair estimate: share the owner's link, follow the answer, order the approved parts.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const id = String(route.params.id)

const { data: estimate, error } = await useAsyncData(`estimate-${id}`, async () => (await api<RepairEstimate>(`/estimates/${id}`)).data)
if (error.value) throw createError({ statusCode: 404, fatal: true })
useSeoMeta({ title: () => estimate.value?.number ?? t('nav.estimates'), robots: 'noindex' })

const money = (v: string | number | null) => (v === null ? '—' : formatMoney(v, locale.value))
const editing = ref(estimate.value?.status === 'draft')
const busy = ref<string | null>(null)
const failure = ref('')
const result = ref<BuyAgainResult | null>(null)
const copied = ref(false)

async function run(key: string, fn: () => Promise<void>) {
  busy.value = key
  failure.value = ''
  try { await fn() } catch (e) { failure.value = toApiError(e).message } finally { busy.value = null }
}
function onSaved(e: RepairEstimate) {
  estimate.value = e
  editing.value = e.status === 'draft'
}
const getLink = () => run('send', async () => { estimate.value = (await api<RepairEstimate>(`/estimates/${id}/send`, { method: 'POST' })).data })
// The workshop job card for this approved estimate (roadmap B2): opened once, then reused.
const openJob = () => run('job', async () => {
  const card = (await api<{ id: string }>('/job-cards', { method: 'POST', body: { estimate_id: id } })).data
  await navigateTo(`/garage/jobs/${card.id}`)
})
const toCart = () => run('cart', async () => {
  result.value = (await api<BuyAgainResult>(`/estimates/${id}/cart`, { method: 'POST' })).data
  await useCartStore().refresh()
})
const destroy = () => run('delete', async () => {
  if (!confirm(t('estimate.confirmDelete'))) return
  await api(`/estimates/${id}`, { method: 'DELETE' })
  await navigateTo('/garage/estimates')
})
async function copyLink() {
  if (!estimate.value?.link) return
  await navigator.clipboard.writeText(estimate.value.link)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
// Sent from the garage's own WhatsApp: the owner sees a number they know.
const whatsappHref = computed(() => {
  const e = estimate.value
  if (!e?.link) return null
  const text = t('estimate.shareText', { name: e.customer_name, vehicle: e.vehicle_label || '', total: money(e.total), link: e.link })
  const phone = (e.customer_phone ?? '').replace(/\D+/g, '')
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
})
const orderable = computed(() => estimate.value?.items.some((i) => i.kind === 'part' && i.approved && i.listing_id) ?? false)
</script>

<template>
  <div v-if="estimate" class="space-y-5">
    <NuxtLink to="/garage/estimates" class="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft class="size-4 rtl:-scale-x-100" />{{ $t('nav.estimates') }}</NuxtLink>

    <header class="flex flex-wrap items-start gap-4">
      <div class="min-w-0 flex-1">
        <p class="text-xs text-slate-500" dir="ltr">{{ estimate.number }}</p>
        <h1 class="text-2xl font-semibold tracking-tight text-slate-950">{{ estimate.customer_name }}</h1>
        <p class="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <StatusPill :status="estimate.status" :label="$t(`estimate.status.${estimate.status}`)" />
          <span v-if="estimate.vehicle_label">{{ estimate.vehicle_label }}</span>
          <span v-if="estimate.plate" dir="ltr">· {{ estimate.plate }}</span>
          <span v-if="estimate.status === 'sent'">· {{ estimate.viewed_at ? $t('estimate.viewed') : $t('estimate.notViewed') }}</span>
          <NuxtLink v-if="estimate.customer" :to="`/garage/customers/${estimate.customer.id}`" class="text-brand-600 hover:underline">· {{ $t('customers.viewCustomer') }}</NuxtLink>
        </p>
      </div>
      <div class="text-end">
        <p class="text-xs text-slate-500">{{ estimate.status === 'approved' ? $t('estimate.approvedTotal') : $t('estimate.total') }}</p>
        <p class="text-2xl font-bold text-slate-950 tabular-nums" dir="ltr">{{ money(estimate.approved_total ?? estimate.total) }}</p>
      </div>
    </header>

    <p v-if="failure" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ failure }}</p>

    <EstimateForm v-if="editing" :estimate="estimate" @saved="onSaved" @cancel="editing = false" />

    <template v-else>
      <!-- The owner's answer, or the link to send -->
      <section v-if="estimate.status === 'approved'" class="card flex flex-wrap items-center gap-4 border-success/30 bg-success-soft/40 p-5">
        <span class="grid size-10 place-items-center rounded-full bg-success-soft text-success"><Check class="size-5" /></span>
        <div class="min-w-0 flex-1">
          <p class="font-semibold text-slate-900">{{ $t('estimate.approvedBy', { name: estimate.responded_by }) }}</p>
          <p class="text-sm text-slate-600">{{ $t('estimate.approvedHint') }}</p>
        </div>
        <button v-if="orderable && auth.can('orders.create')" type="button" class="btn-primary" :disabled="busy === 'cart'" @click="toCart">
          <ShoppingCart class="size-4" />{{ estimate.ordered_at ? $t('estimate.orderAgain') : $t('estimate.orderParts') }}
        </button>
        <template v-if="auth.can('jobs.manage')">
          <NuxtLink v-if="estimate.job_card" :to="`/garage/jobs/${estimate.job_card.id}`" class="btn-secondary">
            <ClipboardList class="size-4" aria-hidden="true" />{{ $t('job.openExisting', { number: estimate.job_card.number }) }}
          </NuxtLink>
          <button v-else type="button" class="btn-secondary" :disabled="busy === 'job'" @click="openJob">
            <ClipboardList class="size-4" aria-hidden="true" />{{ $t('job.open') }}
          </button>
        </template>
      </section>
      <section v-else-if="estimate.status === 'declined'" class="card flex flex-wrap items-center gap-4 p-5">
        <span class="grid size-10 place-items-center rounded-full bg-slate-100 text-slate-500"><X class="size-5" /></span>
        <div class="min-w-0 flex-1">
          <p class="font-semibold text-slate-900">{{ $t('estimate.declinedTitle') }}</p>
          <p v-if="estimate.response_note" class="text-sm text-slate-600">“{{ estimate.response_note }}”</p>
        </div>
        <button type="button" class="btn-secondary" @click="editing = true"><Pencil class="size-4" />{{ $t('estimate.revise') }}</button>
      </section>
      <section v-else class="card p-5">
        <template v-if="estimate.link">
          <p class="font-semibold text-slate-900">{{ estimate.status === 'expired' ? $t('estimate.expiredTitle') : $t('estimate.linkTitle') }}</p>
          <p class="mt-0.5 text-sm text-slate-600">{{ $t('estimate.linkHint', { date: estimate.valid_until ?? '' }) }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <code class="min-w-0 flex-1 truncate rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700" dir="ltr">{{ estimate.link }}</code>
            <a v-if="whatsappHref" :href="whatsappHref" target="_blank" rel="noopener" class="btn-primary"><MessageCircle class="size-4" />{{ $t('estimate.sendWhatsApp') }}</a>
            <button type="button" class="btn-secondary" @click="copyLink"><Copy class="size-4" />{{ copied ? $t('estimate.copied') : $t('estimate.copy') }}</button>
            <a :href="estimate.link" target="_blank" rel="noopener" class="btn-ghost"><ExternalLink class="size-4" />{{ $t('estimate.preview') }}</a>
          </div>
          <button v-if="estimate.status === 'expired'" type="button" class="btn-secondary mt-3" :disabled="busy === 'send'" @click="getLink">{{ $t('estimate.resend') }}</button>
        </template>
        <div v-else class="flex flex-wrap items-center gap-3">
          <p class="flex-1 text-sm text-slate-600">{{ $t('estimate.draftHint') }}</p>
          <button type="button" class="btn-primary" :disabled="busy === 'send'" @click="getLink">{{ $t('estimate.getLink') }}</button>
        </div>
      </section>

      <BuyAgainResult v-if="result" :result="result" />

      <section class="card overflow-hidden">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="px-5 py-2.5 text-start font-medium">{{ $t('estimate.item') }}</th>
              <th class="px-3 py-2.5 text-end font-medium">{{ $t('estimate.qty') }}</th>
              <th class="hidden px-3 py-2.5 text-end font-medium sm:table-cell">{{ $t('estimate.unitPrice') }}</th>
              <th class="px-5 py-2.5 text-end font-medium">{{ $t('estimate.lineTotal') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="i in estimate.items" :key="i.id" :class="i.approved === false ? 'opacity-50' : ''">
              <td class="px-5 py-3">
                <p class="font-medium text-slate-900">
                  {{ i.name }}
                  <span v-if="i.optional" class="ms-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-normal text-slate-600">{{ $t('estimate.optional') }}</span>
                  <span v-if="i.approved === false" class="ms-1 text-xs font-normal text-slate-500">· {{ $t('estimate.leftOut') }}</span>
                </p>
                <p class="text-xs text-slate-500">
                  {{ $t(`estimate.kind.${i.kind}`) }}<span v-if="i.oem_number" class="font-mono" dir="ltr"> · {{ i.oem_number }}</span>
                  <template v-if="i.supplier"> · {{ i.supplier.name }} · {{ $t('estimate.yourCost', { price: money(i.cost_price) }) }}</template>
                  <span v-if="i.available === false" class="text-danger"> · {{ $t('saved.skipped.unavailable') }}</span>
                </p>
              </td>
              <td class="px-3 py-3 text-end tabular-nums" dir="ltr">{{ Number(i.quantity) }}</td>
              <td class="hidden px-3 py-3 text-end tabular-nums sm:table-cell" dir="ltr">{{ money(i.unit_price) }}</td>
              <td class="px-5 py-3 text-end font-medium tabular-nums" dir="ltr">{{ money(i.line_total) }}</td>
            </tr>
          </tbody>
        </table>
        <dl class="ms-auto max-w-xs space-y-1.5 px-5 py-4 text-sm" dir="ltr">
          <div class="flex justify-between gap-6"><dt class="text-slate-500">{{ $t('estimate.parts') }}</dt><dd class="tabular-nums">{{ money(estimate.parts_total) }}</dd></div>
          <div class="flex justify-between gap-6"><dt class="text-slate-500">{{ $t('estimate.labour') }}</dt><dd class="tabular-nums">{{ money(estimate.labour_total) }}</dd></div>
          <div class="flex justify-between gap-6"><dt class="text-slate-500">{{ $t('estimate.vat', { rate: Number(estimate.vat_rate) }) }}</dt><dd class="tabular-nums">{{ money(estimate.vat_total) }}</dd></div>
          <div class="flex justify-between gap-6 border-t border-slate-200 pt-2 text-base font-semibold"><dt>{{ $t('estimate.total') }}</dt><dd class="tabular-nums">{{ money(estimate.total) }}</dd></div>
        </dl>
      </section>

      <p v-if="estimate.notes" class="card p-5 text-sm whitespace-pre-line text-slate-700">{{ estimate.notes }}</p>

      <div class="flex flex-wrap items-center gap-3">
        <button v-if="estimate.status !== 'approved'" type="button" class="btn-secondary" @click="editing = true"><Pencil class="size-4" />{{ $t('common.edit') }}</button>
        <p v-if="estimate.status === 'sent'" class="text-xs text-slate-500">{{ $t('estimate.editHint') }}</p>
        <button v-if="estimate.status !== 'approved'" type="button" class="ms-auto inline-flex items-center gap-1.5 text-sm text-danger hover:underline" @click="destroy"><Trash2 class="size-4" />{{ $t('estimate.delete') }}</button>
      </div>
    </template>
  </div>
</template>
