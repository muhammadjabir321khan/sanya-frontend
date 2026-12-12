<script setup lang="ts">
import type { Dispute, DisputeResolution, Photo } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/** A return or dispute, for the buyer (/garage/cases/…) or the supplier (/supplier/cases/…). */
const props = defineProps<{ id: string; side: 'buyer' | 'supplier' }>()
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
const base = computed(() => (props.side === 'buyer' ? `/disputes/${props.id}` : `/supplier/disputes/${props.id}`))
const ordersBase = computed(() => (props.side === 'buyer' ? '/garage/orders/' : '/supplier/orders/'))
const canAct = computed(() => auth.can(props.side === 'buyer' ? 'orders.create' : 'orders.manage'))

const { data: d, error: loadError } = await useAsyncData(`case-${props.side}-${props.id}`, async () => (await api<Dispute>(base.value)).data)
if (loadError.value || !d.value) throw createError({ statusCode: 404, statusMessage: t('cases.notFound'), fatal: true })
useSeoMeta({ title: () => d.value?.number ?? t('cases.title'), robots: 'noindex' })

const busy = ref(false)
const error = ref<ApiError | null>(null)
const flash = ref(props.side === 'buyer' && useRoute().query.new ? t('cases.createdHint') : '')
async function run(path: string, body?: Record<string, unknown>, confirmText?: string) {
  if (confirmText && !confirm(confirmText)) return
  busy.value = true
  error.value = null
  flash.value = ''
  try {
    const res = await api<Dispute>(`${base.value}/${path}`, { method: 'POST', body })
    d.value = res.data
    flash.value = res.message
    return true
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

const message = ref('')
const sendMessage = async () => {
  if (await run('messages', { body: message.value })) message.value = ''
}
const respondNote = ref('')
const escalateReason = ref('')
const completeForm = reactive({ outcome: '' as DisputeResolution | '', refund_amount: '', restock: true, note: '' })
watchEffect(() => {
  if (d.value && !completeForm.outcome) {
    completeForm.outcome = d.value.requested_resolution
    completeForm.refund_amount = d.value.requested_amount ?? (d.value.requested_resolution === 'refund' ? d.value.claimed_value : '')
  }
})
const needsRefund = computed(() => ['refund', 'partial_refund'].includes(completeForm.outcome))
const complete = () =>
  run('complete', {
    outcome: completeForm.outcome,
    refund_amount: needsRefund.value ? Number(completeForm.refund_amount) : null,
    restock: completeForm.outcome === 'refund' && completeForm.restock,
    note: completeForm.note || null,
  }, t('cases.confirmComplete'))

const photos = computed<Photo[]>({
  get: () => d.value?.photos ?? [],
  set: (v) => {
    if (d.value) d.value.photos = v.map((p) => ({ ...p, side: (p as Photo & { side?: 'buyer' | 'supplier' }).side ?? props.side }))
  },
})
const myPhotos = computed(() => (d.value?.photos ?? []).filter((p) => p.side === props.side).length)

const money = (v: string | number | null) => (v === null ? '—' : formatMoney(v, locale.value))
const date = (v: string | null) => formatDate(v, locale.value)
const firstError = computed(() => (error.value ? (Object.values(error.value.errors)[0]?.[0] ?? error.value.message) : ''))
const statusClass: Record<string, string> = {
  open: 'bg-warning-soft text-warning', accepted: 'bg-info-soft text-info', rejected: 'bg-warning-soft text-warning', escalated: 'bg-danger-soft text-danger',
  resolved: 'bg-success-soft text-success', withdrawn: 'bg-slate-200 text-slate-700', closed: 'bg-slate-200 text-slate-700',
}
const bubble = (side: string) =>
  side === props.side ? 'ms-8 bg-brand-50 border-brand-100' : side === 'admin' ? 'border-info/30 bg-info-soft' : 'me-8 bg-surface border-slate-200'
const who = (m: Dispute['messages'][number]) =>
  m.side === 'admin' ? t('cases.platform') : m.side === props.side ? (m.author ?? t('cases.you')) : (d.value?.counterparty ?? '')
</script>

<template>
  <div v-if="d" class="space-y-5">
    <NuxtLink :to="side === 'buyer' ? '/garage/cases' : '/supplier/cases'" class="text-sm text-slate-500 hover:underline">← {{ $t('cases.title') }}</NuxtLink>
    <header class="flex flex-wrap items-start gap-3">
      <div class="flex-1">
        <h1 class="font-mono text-2xl font-semibold" dir="ltr">{{ d.number }}</h1>
        <p class="text-sm text-slate-600">
          {{ $t(`cases.reason.${d.reason}`) }} ·
          <NuxtLink :to="`${ordersBase}${d.order.id}`" class="font-mono text-brand-600 hover:underline" dir="ltr">{{ d.order.number }}</NuxtLink>
          · {{ d.counterparty }} · {{ date(d.created_at) }}
        </p>
      </div>
      <span class="rounded-full px-3 py-1 text-sm" :class="statusClass[d.status]">{{ $t(`cases.status.${d.status}`) }}</span>
    </header>

    <div v-if="d.fit_guarantee" class="card border-amber-200 bg-amber-50 text-sm">
      <p class="font-semibold text-amber-900">{{ $t('fit.guaranteeTitle') }}</p>
      <p class="text-amber-900">{{ $t(side === 'buyer' ? 'fit.guaranteeBuyer' : 'fit.guaranteeSupplier') }}</p>
    </div>

    <p v-if="flash" class="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{{ flash }}</p>
    <p v-if="firstError" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ firstError }}</p>

    <!-- What happens next -->
    <p class="card border-brand-200 bg-brand-50 text-sm text-brand-900">
      <template v-if="d.status === 'open'">{{ side === 'buyer' ? $t('cases.next.openBuyer', { date: date(d.response_due_at) }) : $t('cases.next.openSupplier', { date: date(d.response_due_at) }) }}</template>
      <template v-else-if="d.status === 'accepted'">{{ side === 'buyer' ? $t('cases.next.acceptedBuyer') : $t('cases.next.acceptedSupplier', { date: date(d.completion_due_at) }) }}</template>
      <template v-else-if="d.status === 'rejected'">{{ side === 'buyer' ? $t('cases.next.rejectedBuyer', { date: date(d.escalate_until) }) : $t('cases.next.rejectedSupplier') }}</template>
      <template v-else-if="d.status === 'escalated'">{{ $t('cases.next.escalated') }}</template>
      <template v-else>{{ $t(`cases.next.${d.status}`) }}</template>
    </p>

    <div class="grid gap-5 lg:grid-cols-3">
      <div class="space-y-5 lg:col-span-2">
        <section class="card space-y-3 text-sm">
          <h2 class="font-semibold">{{ $t('cases.claim') }}</h2>
          <p>
            {{ $t('cases.asksFor') }}: <b>{{ $t(`cases.resolution.${d.requested_resolution}`) }}</b>
            <template v-if="d.requested_amount"> ({{ money(d.requested_amount) }})</template>
          </p>
          <p class="whitespace-pre-line rounded bg-slate-50 p-3">{{ d.description }}</p>
          <ul v-if="d.items.length" class="divide-y rounded border">
            <li v-for="i in d.items" :key="i.order_item_id" class="flex justify-between gap-2 px-3 py-2">
              <span>{{ i.part_name }} <span class="text-xs text-slate-500" dir="ltr">{{ i.part_number }}</span></span>
              <span class="text-slate-600" dir="ltr">× {{ i.quantity }} · {{ money(i.unit_price) }}</span>
            </li>
          </ul>
          <div>
            <p class="mb-1 text-xs text-slate-500">{{ $t('cases.photos') }}</p>
            <PhotoUploader
              v-model="photos"
              :upload-path="`${base}/photos`"
              :can-manage="canAct && !!d.can.photos"
              :max="Math.max(0, 8 - myPhotos)"
            />
          </div>
        </section>

        <section class="card space-y-3 text-sm">
          <h2 class="font-semibold">{{ $t('cases.conversation') }}</h2>
          <div v-for="m in d.messages" :key="m.id" class="rounded-lg border p-3" :class="bubble(m.side)">
            <p class="mb-1 text-xs text-slate-500">{{ who(m) }} · {{ date(m.created_at) }}</p>
            <p class="whitespace-pre-line">{{ m.body }}</p>
          </div>
          <p v-if="!d.messages.length" class="text-slate-500">{{ $t('cases.noMessages') }}</p>
          <form v-if="canAct && d.can.message" class="space-y-2" @submit.prevent="sendMessage">
            <label class="sr-only" :for="`msg-${d.id}`">{{ $t('cases.message') }}</label>
            <textarea :id="`msg-${d.id}`" v-model="message" rows="2" maxlength="2000" class="input" :placeholder="$t('cases.messageHint')" />
            <button class="btn-primary" :disabled="busy || !message.trim()">{{ $t('cases.send') }}</button>
          </form>
        </section>
      </div>

      <aside class="space-y-5">
        <!-- Supplier: answer -->
        <section v-if="canAct && side === 'supplier' && (d.can.accept || d.can.reject)" class="card space-y-3 text-sm">
          <h2 class="font-semibold">{{ $t('cases.respond') }}</h2>
          <label class="label" :for="`note-${d.id}`">{{ $t('cases.respondNote') }}</label>
          <textarea :id="`note-${d.id}`" v-model="respondNote" rows="3" maxlength="1000" class="input" />
          <div class="flex gap-2">
            <button type="button" class="btn-primary flex-1" :disabled="busy" @click="run('accept', { note: respondNote || null }, $t('cases.confirmAccept'))">{{ $t('cases.accept') }}</button>
            <button type="button" class="btn-ghost flex-1 text-danger" :disabled="busy || respondNote.trim().length < 5" @click="run('reject', { note: respondNote }, $t('cases.confirmReject'))">
              {{ $t('cases.reject') }}
            </button>
          </div>
          <p class="text-xs text-slate-500">{{ $t('cases.rejectHelp') }}</p>
        </section>

        <!-- Supplier: complete -->
        <form v-if="canAct && side === 'supplier' && d.can.complete" class="card space-y-3 text-sm" @submit.prevent="complete">
          <h2 class="font-semibold">{{ $t('cases.complete') }}</h2>
          <label class="label" :for="`out-${d.id}`">{{ $t('cases.outcome') }}</label>
          <select :id="`out-${d.id}`" v-model="completeForm.outcome" class="input">
            <option v-for="o in ['refund', 'replacement', 'partial_refund', 'repair', 'other']" :key="o" :value="o">{{ $t(`cases.resolution.${o}`) }}</option>
          </select>
          <template v-if="needsRefund">
            <label class="label" :for="`ref-${d.id}`">{{ $t('cases.refundAmount', { max: money(d.claimed_value) }) }}</label>
            <input :id="`ref-${d.id}`" v-model="completeForm.refund_amount" type="number" min="0" step="0.01" class="input" dir="ltr">
          </template>
          <label v-if="completeForm.outcome === 'refund' && d.items.length" class="flex items-center gap-2">
            <input v-model="completeForm.restock" type="checkbox" class="accent-brand-600"> {{ $t('cases.restock') }}
          </label>
          <label class="label" :for="`cn-${d.id}`">{{ $t('cases.completeNote') }}</label>
          <textarea :id="`cn-${d.id}`" v-model="completeForm.note" rows="2" maxlength="1000" class="input" />
          <p class="text-xs text-slate-500">{{ $t('cases.refundHelp') }}</p>
          <button class="btn-primary w-full" :disabled="busy">{{ $t('cases.markResolved') }}</button>
        </form>

        <!-- Buyer: escalate / withdraw -->
        <section v-if="canAct && side === 'buyer' && (d.can.escalate || d.can.withdraw)" class="card space-y-3 text-sm">
          <template v-if="d.can.escalate">
            <h2 class="font-semibold">{{ $t('cases.escalate') }}</h2>
            <label class="label" :for="`esc-${d.id}`">{{ $t('cases.escalateReason') }}</label>
            <textarea :id="`esc-${d.id}`" v-model="escalateReason" rows="3" maxlength="500" class="input" />
            <button type="button" class="btn-primary w-full" :disabled="busy || escalateReason.trim().length < 5" @click="run('escalate', { reason: escalateReason })">{{ $t('cases.escalate') }}</button>
          </template>
          <button v-if="d.can.withdraw" type="button" class="btn-ghost w-full text-slate-600" :disabled="busy" @click="run('withdraw', {}, $t('cases.confirmWithdraw'))">
            {{ $t('cases.withdraw') }}
          </button>
        </section>

        <section v-if="d.supplier_note || d.resolved_at" class="card space-y-2 text-sm">
          <template v-if="d.supplier_note">
            <h2 class="font-semibold">{{ $t('cases.supplierAnswer') }}</h2>
            <p class="whitespace-pre-line">{{ d.supplier_note }}</p>
          </template>
          <template v-if="d.resolved_at">
            <h2 class="pt-2 font-semibold">{{ $t('cases.outcomeTitle') }}</h2>
            <p v-if="d.decision">{{ $t(`cases.decision.${d.decision}`) }}</p>
            <p v-if="d.outcome && d.outcome !== 'none'">{{ $t(`cases.resolution.${d.outcome}`) }}<template v-if="d.refund_amount"> · {{ money(d.refund_amount) }}</template></p>
            <p v-if="d.resolution_note" class="whitespace-pre-line text-slate-600">{{ d.resolution_note }}</p>
          </template>
        </section>

        <section v-if="d.return_policy" class="card text-sm">
          <h2 class="font-semibold">{{ $t('cases.returnPolicy') }}</h2>
          <p class="whitespace-pre-line text-slate-600">{{ d.return_policy }}</p>
        </section>

        <section class="card text-sm">
          <h2 class="mb-2 font-semibold">{{ $t('cases.history') }}</h2>
          <ol class="space-y-1">
            <li v-for="(h, k) in d.history" :key="k">
              {{ $t(`cases.status.${h.to}`) }} <span class="text-xs text-slate-500">· {{ date(h.at) }}</span>
              <p v-if="h.note" class="text-xs text-slate-500">{{ h.note }}</p>
            </li>
          </ol>
        </section>
      </aside>
    </div>
  </div>
</template>
