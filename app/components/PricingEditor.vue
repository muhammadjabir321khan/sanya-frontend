<script setup lang="ts">
import { Plus, Tag, Trash2 } from 'lucide-vue-next'
import type { ListingPricing } from '~/types/api'

/** A supplier's time-limited offer and quantity prices on one listing. */
const props = defineProps<{ listingId: string; canManage: boolean }>()
const { t, locale } = useI18n()
const api = useApi()
const uid = useId()

const { data, refresh } = await useAsyncData(`pricing-${props.listingId}`, async () => (await api<ListingPricing>(`/inventory/${props.listingId}/pricing`)).data)

// <input type="datetime-local"> wants local "YYYY-MM-DDTHH:mm".
const toLocal = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
const form = reactive({
  tiers: [] as { min_quantity: number | null; price: number | null }[],
  sale: null as { price: number | null; starts_at: string; ends_at: string } | null,
})
function load() {
  form.tiers = (data.value?.tiers ?? []).map((x) => ({ min_quantity: x.min_quantity, price: Number(x.price) }))
  form.sale = data.value?.sale ? { price: Number(data.value.sale.price), starts_at: toLocal(data.value.sale.starts_at), ends_at: toLocal(data.value.sale.ends_at) } : null
}
watch(data, load, { immediate: true })

function addSale() {
  const end = new Date(Date.now() + 7 * 86_400_000)
  form.sale = { price: null, starts_at: '', ends_at: toLocal(end.toISOString()) }
}
function addTier() {
  const last = form.tiers.at(-1)
  form.tiers.push({ min_quantity: last?.min_quantity ? last.min_quantity * 2 : 5, price: null })
}

const busy = ref(false)
const done = ref(false)
const errors = ref<Record<string, string[]>>({})
const general = ref('')
async function save() {
  busy.value = true
  errors.value = {}
  general.value = ''
  try {
    data.value = (await api<ListingPricing>(`/inventory/${props.listingId}/pricing`, {
      method: 'PUT',
      body: {
        tiers: form.tiers.filter((x) => x.min_quantity && x.price),
        sale: form.sale?.price ? {
          price: form.sale.price,
          starts_at: form.sale.starts_at ? new Date(form.sale.starts_at).toISOString() : null,
          ends_at: new Date(form.sale.ends_at).toISOString(),
        } : null,
      },
    })).data
    done.value = true
    setTimeout(() => (done.value = false), 3000)
  } catch (e) {
    const err = toApiError(e)
    errors.value = err.errors ?? {}
    if (!Object.keys(errors.value).length) general.value = err.message
  } finally {
    busy.value = false
  }
}
const err = (key: string) => errors.value[key]?.[0]

const money = (v: string | number) => formatMoney(v, locale.value)
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale.value === 'ar' ? 'ar-AE' : 'en-AE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '')
const status = computed(() => {
  const s = data.value?.sale
  if (!s || !data.value) return null
  if (data.value.on_sale) return { cls: 'bg-rose-50 text-rose-700', text: t('deals.editor.running', { pct: Math.round((1 - Number(s.price) / Number(data.value.list_price)) * 100), date: day(s.ends_at) }) }
  if (s.starts_at && new Date(s.starts_at) > new Date()) return { cls: 'bg-amber-50 text-amber-800', text: t('deals.editor.scheduled', { date: day(s.starts_at) }) }
  return { cls: 'bg-slate-100 text-slate-600', text: t('deals.editor.ended') }
})
defineExpose({ refresh })
</script>

<template>
  <section v-if="data" class="card space-y-5">
    <header class="flex flex-wrap items-start gap-3">
      <span class="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><Tag class="size-5" /></span>
      <div class="min-w-0 flex-1">
        <h2 class="font-semibold">{{ $t('deals.editor.title') }}</h2>
        <p class="text-sm text-slate-500">{{ $t('deals.editor.sub') }}</p>
      </div>
      <p class="text-sm text-slate-500">{{ $t('deals.editor.listPrice') }}: <b class="text-slate-900 tabular-nums" dir="ltr">{{ money(data.list_price) }}</b></p>
    </header>

    <form class="space-y-5" @submit.prevent="save">
      <!-- Offer -->
      <fieldset class="space-y-3 rounded-xl border border-slate-200 p-4" :disabled="!canManage">
        <legend class="px-1 text-sm font-semibold">{{ $t('deals.editor.sale') }}</legend>
        <p v-if="status" class="w-fit rounded-lg px-2.5 py-1 text-xs font-medium" :class="status.cls">{{ status.text }}</p>
        <template v-if="form.sale">
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="label" :for="`${uid}-sp`">{{ $t('deals.editor.salePrice') }}</label>
              <input :id="`${uid}-sp`" v-model.number="form.sale.price" type="number" min="0.01" step="0.01" class="input" dir="ltr" required>
              <p v-if="err('sale.price')" class="field-error">{{ err('sale.price') }}</p>
            </div>
            <div>
              <label class="label" :for="`${uid}-ss`">{{ $t('deals.editor.starts') }}</label>
              <input :id="`${uid}-ss`" v-model="form.sale.starts_at" type="datetime-local" class="input" dir="ltr">
              <p v-if="err('sale.starts_at')" class="field-error">{{ err('sale.starts_at') }}</p>
            </div>
            <div>
              <label class="label" :for="`${uid}-se`">{{ $t('deals.editor.ends') }}</label>
              <input :id="`${uid}-se`" v-model="form.sale.ends_at" type="datetime-local" class="input" dir="ltr" required>
              <p v-if="err('sale.ends_at')" class="field-error">{{ err('sale.ends_at') }}</p>
            </div>
          </div>
          <button v-if="canManage" type="button" class="text-sm text-danger hover:underline" @click="form.sale = null">{{ $t('deals.editor.removeSale') }}</button>
        </template>
        <template v-else>
          <p class="text-sm text-slate-500">{{ $t('deals.editor.noSale') }}</p>
          <button v-if="canManage" type="button" class="btn-secondary text-sm" @click="addSale"><Plus class="size-4" />{{ $t('deals.editor.addSale') }}</button>
        </template>
      </fieldset>

      <!-- Quantity prices -->
      <fieldset class="space-y-3 rounded-xl border border-slate-200 p-4" :disabled="!canManage">
        <legend class="px-1 text-sm font-semibold">{{ $t('deals.editor.tiers') }}</legend>
        <p class="text-xs text-slate-500">{{ $t('deals.editor.tiersHint') }}</p>
        <p v-if="err('tiers')" class="field-error">{{ err('tiers') }}</p>
        <div v-for="(tier, i) in form.tiers" :key="i" class="grid items-start gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label class="label" :for="`${uid}-q${i}`">{{ $t('deals.editor.minQty') }}</label>
            <input :id="`${uid}-q${i}`" v-model.number="tier.min_quantity" type="number" min="2" class="input" dir="ltr" required>
            <p v-if="err(`tiers.${i}.min_quantity`)" class="field-error">{{ err(`tiers.${i}.min_quantity`) }}</p>
          </div>
          <div>
            <label class="label" :for="`${uid}-p${i}`">{{ $t('deals.editor.tierPrice') }}</label>
            <input :id="`${uid}-p${i}`" v-model.number="tier.price" type="number" min="0.01" step="0.01" class="input" dir="ltr" required>
            <p v-if="err(`tiers.${i}.price`)" class="field-error">{{ err(`tiers.${i}.price`) }}</p>
          </div>
          <button v-if="canManage" type="button" class="btn-ghost mt-6 text-danger" :aria-label="$t('deals.editor.removeTier')" @click="form.tiers.splice(i, 1)"><Trash2 class="size-4" /></button>
        </div>
        <button v-if="canManage && form.tiers.length < 4" type="button" class="btn-secondary text-sm" @click="addTier"><Plus class="size-4" />{{ $t('deals.editor.addTier') }}</button>
      </fieldset>

      <div v-if="canManage" class="flex flex-wrap items-center gap-3">
        <button class="btn-primary" :disabled="busy">{{ $t('deals.editor.save') }}</button>
        <p v-if="done" class="text-sm text-success" role="status">{{ $t('deals.editor.saved') }}</p>
        <p v-if="general" class="field-error">{{ general }}</p>
      </div>
    </form>
  </section>
</template>
