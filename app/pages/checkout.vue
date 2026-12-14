<script setup lang="ts">
import type { Branch, CheckoutPreview, DeliveryMethod, Order, PaymentMethod, Vehicle } from '~/types/api'
import { ApiError } from '~/utils/api-error'

definePageMeta({ middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('checkout.title'), robots: 'noindex' })

const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const cart = useCartStore()
const supplierId = computed(() => (route.query.supplier as string) || null)
const quotationId = computed(() => (route.query.quotation as string) || null)
if (!supplierId.value && !quotationId.value) await navigateTo('/cart')

const form = reactive({
  delivery_method: 'delivery' as DeliveryMethod,
  branch_id: null as number | null,
  delivery_emirate: auth.company?.emirate ?? 'sharjah',
  delivery_area: '',
  delivery_address: '',
  contact_name: auth.user?.name ?? '',
  contact_phone: auth.user?.phone ?? '',
  payment_method: 'cod' as PaymentMethod,
  notes: '',
  vehicle_id: '',
  vin: '',
  po_number: '',
  reward_id: '', // a free-delivery voucher taken with loyalty points (roadmap B5)
})
const poRequired = computed(() => !!auth.company?.require_po_number)

const { data: branches } = await useAsyncData('checkout-branches', async () => (await api<Branch[]>('/branches')).data.filter((b) => b.is_active))
if (branches.value?.length) {
  form.branch_id = branches.value[0]!.id
}
const { data: vehicles } = await useAsyncData('checkout-vehicles', async () => (await api<Vehicle[]>('/vehicles').catch(() => ({ data: [] as Vehicle[] }))).data, { default: () => [] })
const chosenVehicle = computed(() => vehicles.value.find((v) => v.id === form.vehicle_id) ?? null)
const vinOk = computed(() => /^[A-HJ-NPR-Z0-9]{17}$/.test(form.vin.replace(/\s+/g, '').toUpperCase()))
const fitCovered = computed(() => (chosenVehicle.value ? !!chosenVehicle.value.chassis_number : vinOk.value))
const branch = computed(() => branches.value?.find((b) => b.id === form.branch_id) ?? null)
const emirate = computed(() => (form.delivery_method === 'pickup' ? undefined : branch.value?.emirate ?? form.delivery_emirate))

const { data: preview, error: previewError, refresh } = await useAsyncData(
  () => `checkout-${supplierId.value ?? quotationId.value}`,
  async () => (await api<CheckoutPreview>('/checkout/preview', {
    query: {
      supplier_id: supplierId.value ?? undefined,
      quotation_id: quotationId.value ?? undefined,
      delivery_method: form.delivery_method,
      delivery_emirate: emirate.value,
      reward_id: form.delivery_method === 'delivery' ? form.reward_id || undefined : undefined,
    },
  })).data,
)
watch([() => form.delivery_method, emirate, () => form.reward_id], () => refresh())
// Drop a chosen voucher when it no longer applies (pickup, or the order ships free anyway).
watch(preview, (p) => {
  if (form.reward_id && !p?.vouchers.some((v) => v.id === form.reward_id)) form.reward_id = ''
})
const useVoucher = computed({
  get: () => !!form.reward_id,
  set: (on: boolean) => { form.reward_id = on ? preview.value?.vouchers[0]?.id ?? '' : '' },
})

const errors = ref<Record<string, string>>({})
const general = ref('')
const busy = ref(false)
const verified = computed(() => auth.company?.verification_status === 'verified')
// Above the member's spending limit the purchase goes to an approver first (roadmap B1).
const spendingLimit = computed(() => {
  const m = auth.company?.membership
  return m?.spending_limit != null && !auth.can('orders.approve') ? Number(m.spending_limit) : null
})
const needsApproval = computed(() => spendingLimit.value !== null && !!preview.value && Number(preview.value.totals.total) > spendingLimit.value)
const approvalNote = ref('')
const allAvailable = computed(() => preview.value?.lines.every((l) => l.available) ?? false)
const ids = { po: useId(), vehicle: useId(), vin: useId(), notes: useId(), address: useId(), area: useId(), emirate: useId(), name: useId(), phone: useId(), branch: useId() }

async function place() {
  busy.value = true
  errors.value = {}
  general.value = ''
  try {
    const res = await api<(Order & { card_checkout_url?: string | null }) | { approval_required: true; approval: { id: string } }>('/orders', {
      method: 'POST',
      body: {
        supplier_id: supplierId.value ?? undefined,
        quotation_id: quotationId.value ?? undefined,
        delivery_method: form.delivery_method,
        branch_id: form.delivery_method === 'delivery' ? form.branch_id ?? undefined : undefined,
        delivery_emirate: form.delivery_method === 'delivery' && !form.branch_id ? form.delivery_emirate : undefined,
        delivery_area: form.delivery_method === 'delivery' && !form.branch_id ? form.delivery_area || undefined : undefined,
        delivery_address: form.delivery_method === 'delivery' && !form.branch_id ? form.delivery_address : undefined,
        contact_name: form.contact_name || undefined,
        contact_phone: form.contact_phone || undefined,
        payment_method: form.payment_method,
        notes: form.notes || undefined,
        po_number: form.po_number.trim() || undefined,
        vehicle_id: form.vehicle_id || undefined,
        vin: !form.vehicle_id && form.vin.trim() ? form.vin.replace(/\s+/g, '').toUpperCase() : undefined,
        approval_note: needsApproval.value ? approvalNote.value.trim() || undefined : undefined,
        reward_id: form.delivery_method === 'delivery' ? form.reward_id || undefined : undefined,
      },
    })
    if (supplierId.value) cart.refresh().catch(() => {})
    if ('approval_required' in res.data) await navigateTo(`/garage/approvals/${res.data.approval.id}`)
    // Card: on to Stripe's page to hold the card (if Stripe could not be reached, the order page offers a retry).
    else if (res.data.card_checkout_url) await navigateTo(res.data.card_checkout_url, { external: true })
    else await navigateTo(`/garage/orders/${res.data.id}`)
  } catch (e) {
    if (e instanceof ApiError) {
      errors.value = Object.fromEntries(Object.keys(e.errors ?? {}).map((k) => [k, e.first(k) ?? '']))
      general.value = e.first('order') ?? e.first('cart') ?? e.first('supplier_id') ?? e.first('quotation_id') ?? (Object.keys(errors.value).length ? '' : e.message)
    } else {
      general.value = String(e)
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <h1 class="text-3xl font-semibold tracking-tight text-slate-900">{{ $t('checkout.title') }}</h1>
    <p v-if="previewError" class="pub-card mt-4 text-danger">{{ (previewError as Error).message }}</p>

    <form v-else-if="preview" class="mt-6 grid gap-6 md:grid-cols-5" @submit.prevent="place">
      <div class="space-y-6 md:col-span-3">
        <section class="pub-card space-y-3">
          <h2 class="font-semibold text-slate-900">{{ $t('checkout.howToReceive') }}</h2>
          <label v-for="m in (['delivery', 'pickup'] as const)" :key="m" class="flex cursor-pointer gap-3 rounded-xl border p-4 transition" :class="form.delivery_method === m ? 'border-brand-600 bg-brand-50' : 'border-slate-200'">
            <input v-model="form.delivery_method" type="radio" :value="m" class="mt-1">
            <span>
              <span class="font-medium">{{ $t(`checkout.${m}`) }}</span>
              <span class="block text-sm text-slate-600">{{ $t(`checkout.${m}Help`) }}</span>
              <span v-if="m === 'pickup' && preview.supplier.address" class="block text-sm text-slate-500">{{ preview.supplier.address }}</span>
            </span>
          </label>
        </section>

        <section v-if="form.delivery_method === 'delivery'" class="pub-card space-y-3">
          <h2 class="font-semibold text-slate-900">{{ $t('checkout.address') }}</h2>
          <div v-if="branches?.length">
            <label class="label" :for="ids.branch">{{ $t('checkout.useBranch') }}</label>
            <select :id="ids.branch" v-model="form.branch_id" class="input">
              <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}{{ b.area ? ` – ${$t(`area.${b.area}`)}` : '' }}</option>
              <option :value="null">{{ $t('checkout.otherAddress') }}</option>
            </select>
            <p v-if="branch?.address" class="mt-1 text-sm text-slate-500">{{ branch.address }}</p>
          </div>
          <template v-if="!form.branch_id">
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label" :for="ids.emirate">{{ $t('checkout.emirate') }}</label>
                <select :id="ids.emirate" v-model="form.delivery_emirate" class="input">
                  <option v-for="e in EMIRATES" :key="e" :value="e">{{ $t(`emirates.${e}`) }}</option>
                </select>
              </div>
              <div>
                <label class="label" :for="ids.area">{{ $t('checkout.area') }}</label>
                <select v-if="form.delivery_emirate === 'sharjah'" :id="ids.area" v-model="form.delivery_area" class="input">
                  <option value="">—</option>
                  <option v-for="a in SHARJAH_AREAS" :key="a" :value="a">{{ $t(`area.${a}`) }}</option>
                </select>
                <input v-else :id="ids.area" v-model="form.delivery_area" class="input" maxlength="60">
              </div>
            </div>
            <div>
              <label class="label" :for="ids.address">{{ $t('checkout.addressLine') }}</label>
              <textarea :id="ids.address" v-model="form.delivery_address" class="input" rows="2" maxlength="500" :placeholder="$t('checkout.addressPlaceholder')" />
              <p v-if="errors.delivery_address" class="field-error">{{ errors.delivery_address }}</p>
            </div>
          </template>
          <p v-if="errors.branch_id" class="field-error">{{ errors.branch_id }}</p>
        </section>

        <section class="pub-card space-y-3">
          <h2 class="font-semibold text-slate-900">{{ $t('checkout.vehicleTitle') }} <span class="text-sm font-normal text-slate-400">({{ $t('common.optional') }})</span></h2>
          <p class="text-sm text-slate-600">{{ $t('checkout.vehicleHelp') }}</p>
          <div v-if="vehicles.length">
            <label class="label" :for="ids.vehicle">{{ $t('checkout.vehicleSaved') }}</label>
            <select :id="ids.vehicle" v-model="form.vehicle_id" class="input">
              <option value="">{{ $t('checkout.vehicleNone') }}</option>
              <option v-for="v in vehicles" :key="v.id" :value="v.id">{{ v.nickname ? `${v.nickname} – ` : '' }}{{ v.title }}{{ v.chassis_number ? '' : ` (${$t('checkout.noVin')})` }}</option>
            </select>
          </div>
          <div v-if="!form.vehicle_id">
            <label class="label" :for="ids.vin">{{ $t('checkout.vinLabel') }}</label>
            <input :id="ids.vin" v-model="form.vin" class="input font-mono uppercase" dir="ltr" maxlength="20" autocomplete="off" :placeholder="$t('checkout.vinPlaceholder')">
            <p v-if="errors.vin" class="field-error">{{ errors.vin }}</p>
            <p v-else-if="form.vin.trim() && !vinOk" class="text-xs text-slate-500">{{ $t('checkout.vinHint') }}</p>
          </div>
          <p v-if="errors.vehicle_id" class="field-error">{{ errors.vehicle_id }}</p>
          <p v-if="fitCovered" class="rounded-lg bg-success-soft p-3 text-sm text-success">{{ $t('checkout.fitCovered') }}</p>
          <p v-else-if="chosenVehicle" class="rounded-lg bg-warning-soft p-3 text-sm text-warning">{{ $t('checkout.fitNeedsVin') }}</p>
        </section>

        <section class="pub-card space-y-3">
          <h2 class="font-semibold text-slate-900">{{ $t('checkout.contact') }}</h2>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="label" :for="ids.name">{{ $t('checkout.contactName') }}</label>
              <input :id="ids.name" v-model="form.contact_name" class="input" maxlength="100">
            </div>
            <div>
              <label class="label" :for="ids.phone">{{ $t('checkout.contactPhone') }}</label>
              <input :id="ids.phone" v-model="form.contact_phone" class="input" type="tel" dir="ltr" maxlength="20">
              <p v-if="errors.contact_phone" class="field-error">{{ errors.contact_phone }}</p>
            </div>
          </div>
        </section>

        <section class="pub-card space-y-3">
          <h2 class="font-semibold text-slate-900">{{ $t('checkout.payment') }}</h2>
          <label v-if="preview.vouchers.length" class="flex cursor-pointer gap-3 rounded-xl border p-4 transition" :class="useVoucher ? 'border-brand-600 bg-brand-50' : 'border-slate-200'">
            <input v-model="useVoucher" type="checkbox" class="mt-1">
            <span>
              <span class="font-medium">{{ $t('rewards.useVoucher') }}</span>
              <span class="block text-sm text-slate-600">{{ $t('rewards.useVoucherHelp', preview.vouchers.length) }}</span>
            </span>
          </label>
          <p v-if="errors.reward_id" class="field-error">{{ errors.reward_id }}</p>
          <label v-for="m in preview.payment_methods" :key="m" class="flex cursor-pointer gap-3 rounded-xl border p-4 transition" :class="form.payment_method === m ? 'border-brand-600 bg-brand-50' : 'border-slate-200'">
            <input v-model="form.payment_method" type="radio" :value="m" class="mt-1">
            <span>
              <span class="font-medium">{{ $t(`checkout.${m}`) }}</span>
              <span class="block text-sm text-slate-600">{{ $t(`checkout.${m}Help`) }}</span>
            </span>
          </label>
          <div>
            <label class="label" :for="ids.po">{{ $t('po.label') }} <span v-if="!poRequired" class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <input :id="ids.po" v-model="form.po_number" class="input max-w-xs" dir="ltr" maxlength="40" :required="poRequired" :placeholder="$t('po.placeholder')">
            <p v-if="errors.po_number" class="field-error">{{ errors.po_number }}</p>
            <p v-else class="text-xs text-slate-500">{{ $t('po.help') }}</p>
          </div>
          <div>
            <label class="label" :for="ids.notes">{{ $t('checkout.notes') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
            <textarea :id="ids.notes" v-model="form.notes" class="input" rows="2" maxlength="1000" :placeholder="$t('checkout.notesPlaceholder')" />
          </div>
        </section>
      </div>

      <aside class="space-y-4 md:col-span-2">
        <section class="pub-card space-y-3 md:sticky md:top-4">
          <h2 class="font-semibold text-slate-900">{{ quotationId ? $t('checkout.fromQuote') : $t('checkout.from', { name: preview.supplier.name }) }}</h2>
          <p v-if="quotationId" class="text-sm text-slate-600">{{ preview.supplier.name }}</p>
          <ul class="divide-y divide-slate-100 text-sm">
            <li v-for="(l, i) in preview.lines" :key="i" class="flex justify-between gap-2 py-2" :class="{ 'text-danger': !l.available }">
              <span>{{ l.quantity }} × {{ l.name }}</span>
              <span class="tabular-nums" dir="ltr">{{ formatMoney(l.line_total, locale) }}</span>
            </li>
          </ul>
          <dl class="space-y-1 border-t border-slate-100 pt-3 text-sm">
            <div class="flex justify-between"><dt>{{ $t('checkout.subtotal') }}</dt><dd dir="ltr">{{ formatMoney(preview.totals.subtotal, locale) }}</dd></div>
            <div class="flex justify-between text-slate-600">
              <dt>{{ $t('checkout.deliveryFee') }}</dt>
              <dd dir="ltr">{{ preview.totals.delivery_fee ? formatMoney(preview.totals.delivery_fee, locale) : form.reward_id ? $t('rewards.freeWithVoucher') : $t('checkout.free') }}</dd>
            </div>
            <div class="flex justify-between text-base font-semibold"><dt>{{ $t('checkout.total') }}</dt><dd dir="ltr">{{ formatMoney(preview.totals.total, locale) }}</dd></div>
            <p class="text-xs text-slate-500">
              {{ preview.totals.vat_registered ? `${$t('checkout.vat')} ${formatMoney(preview.totals.vat_amount, locale)}` : $t('checkout.noVat') }}
            </p>
          </dl>
          <p v-if="!verified" class="rounded-lg bg-warning-soft p-3 text-sm text-warning">{{ $t('checkout.unverified') }}</p>
          <p v-if="!allAvailable" class="text-sm text-danger">{{ $t('cart.fixToContinue') }}</p>
          <p v-if="general" class="field-error" role="alert">{{ general }}</p>
          <div v-if="needsApproval" class="space-y-2 rounded-lg border border-warning/30 bg-warning-soft p-3 text-sm" role="note">
            <p class="font-medium text-warning">{{ $t('approval.checkoutNotice', { limit: formatMoney(spendingLimit!, locale) }) }}</p>
            <label class="label" for="approval-note">{{ $t('approval.noteForApprover') }} <span class="font-normal text-slate-400">({{ $t('common.optional') }})</span></label>
            <textarea id="approval-note" v-model="approvalNote" class="input" rows="2" maxlength="500" />
          </div>
          <button type="submit" class="btn-primary w-full" :disabled="busy || !verified || !allAvailable || (poRequired && !form.po_number.trim())">{{ busy ? $t('checkout.placing') : needsApproval ? $t('approval.send') : $t('checkout.place') }}</button>
          <p class="text-xs text-slate-500">{{ $t('checkout.terms') }}</p>
        </section>
      </aside>
    </form>
  </div>
</template>
