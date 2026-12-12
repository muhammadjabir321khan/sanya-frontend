<script setup lang="ts">
import type { Branch, Listing, ListingStatus, Part, PartBrand, PartCategory, PartCondition } from '~/types/api'
import type { ApiError } from '~/utils/api-error'
import type { FitmentInput } from '~/components/FitmentEditor.vue'

/** Create or edit a listing. Stock is set here only when creating; later changes go through stock adjustments. */
const props = defineProps<{ listing?: Listing | null }>()
const emit = defineEmits<{ saved: [listing: Listing] }>()

const api = useApi()
const { locale } = useI18n()
const creating = computed(() => !props.listing)

const [{ data: categories }, { data: brands }, { data: branches }] = await Promise.all([
  usePartCategories(),
  useAsyncData('part-brands', async () => (await api<PartBrand[]>('/catalogue/brands', { company: false })).data, { default: () => [] as PartBrand[] }),
  useAsyncData('my-branches', async () => (await api<Branch[]>('/branches')).data, { default: () => [] as Branch[] }),
])

const l = props.listing
const form = reactive({
  part: l?.part?.id ?? null as string | null,
  title: l?.title ?? '',
  title_ar: l?.title_ar ?? '',
  oem_number: l?.oem_number ?? '',
  sku: l?.sku ?? '',
  category_id: l?.category?.id ?? null as number | null,
  brand_id: l?.brand?.id ?? null as number | null,
  branch_id: l?.branch?.id ?? null as number | null,
  condition: (l?.condition ?? 'new_aftermarket') as PartCondition,
  price: l ? Number(l.price) : (null as number | null),
  stock_qty: 1,
  low_stock_threshold: l?.low_stock_threshold ?? null as number | null,
  warranty_days: l?.warranty_days ?? null as number | null,
  return_days: l?.return_days ?? null as number | null,
  description: l?.description ?? '',
  status: (l?.status === 'blocked' ? 'paused' : l?.status ?? 'active') as ListingStatus,
})
const fitments = ref<FitmentInput[]>((l?.fitments ?? []).map((f) => ({
  make_id: f.make_id, model_id: f.model_id, generation_id: f.generation_id, engine_id: f.engine_id, year_from: f.year_from, year_to: f.year_to,
})))
// New listing opened from demand insights: ?title=…&oem=…&category=<slug>
if (!l) {
  const q = useRoute().query
  if (typeof q.title === 'string') form.title = q.title.slice(0, 200)
  if (typeof q.oem === 'string') form.oem_number = q.oem.slice(0, 60)
  if (typeof q.category === 'string') {
    const flat = categories.value.flatMap((c) => [c, ...(c.children ?? [])])
    form.category_id = flat.find((c) => c.slug === q.category)?.id ?? null
  }
}
const linkedPart = ref<{ id: string; name: string; oem_number: string | null } | null>(l?.part ?? null)

function usePart(p: Part) {
  linkedPart.value = { id: p.id, name: p.name, oem_number: p.oem_number }
  form.part = p.id
  form.title ||= p.name_en
  form.title_ar ||= p.name_ar ?? ''
  form.oem_number ||= p.oem_number ?? ''
  form.category_id ??= p.category?.id ?? null
  form.brand_id ??= p.brand?.id ?? null
}
function unlinkPart() {
  linkedPart.value = null
  form.part = null
}

const error = ref<ApiError | null>(null)
const saving = ref(false)
const err = (k: string) => error.value?.first(k)

async function save() {
  saving.value = true
  error.value = null
  try {
    const empty = (v: unknown) => (v === '' ? null : v)
    const body: Record<string, unknown> = {
      ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, empty(v)])),
      fitments: fitments.value.filter((f) => f.make_id),
    }
    if (!creating.value) delete body.stock_qty
    const res = creating.value
      ? await api<Listing>('/inventory', { method: 'POST', body })
      : await api<Listing>(`/inventory/${props.listing!.id}`, { method: 'PUT', body })
    emit('saved', res.data)
  } catch (e) {
    error.value = e as ApiError
  } finally {
    saving.value = false
  }
}

const catName = (c: PartCategory) => c.name
const conditions = PART_CONDITIONS
const statuses: ListingStatus[] = ['active', 'paused', 'draft']
</script>

<template>
  <form class="space-y-6" @submit.prevent="save">
    <section class="card space-y-3">
      <h2 class="font-semibold">{{ $t('inventory.fromCatalogue') }}</h2>
      <div v-if="linkedPart" class="flex flex-wrap items-center gap-3 rounded-lg bg-brand-50 p-3 text-sm">
        <span class="flex-1">{{ $t('inventory.linkedTo') }} <strong>{{ linkedPart.name }}</strong> <span class="font-mono" dir="ltr">{{ linkedPart.oem_number }}</span></span>
        <button type="button" class="text-brand-600 hover:underline" @click="unlinkPart">{{ $t('inventory.unlink') }}</button>
      </div>
      <template v-else>
        <CataloguePartSearch @select="usePart" />
        <p class="text-xs text-slate-500">{{ $t('inventory.fromCatalogueHelp') }}</p>
      </template>
    </section>

    <section class="card grid gap-4 sm:grid-cols-2">
      <div class="sm:col-span-2">
        <label class="label" for="title">{{ $t('inventory.title') }}</label>
        <input id="title" v-model="form.title" class="input" required maxlength="200">
        <p v-if="err('title')" class="field-error">{{ err('title') }}</p>
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="title_ar">{{ $t('inventory.titleAr') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input id="title_ar" v-model="form.title_ar" class="input" dir="rtl" maxlength="200">
      </div>
      <div>
        <label class="label" for="oem">{{ $t('inventory.oemNumber') }}</label>
        <input id="oem" v-model="form.oem_number" class="input font-mono" dir="ltr" maxlength="60">
        <p v-if="err('oem_number')" class="field-error">{{ err('oem_number') }}</p>
      </div>
      <div>
        <label class="label" for="sku">{{ $t('inventory.sku') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input id="sku" v-model="form.sku" class="input font-mono" dir="ltr" maxlength="60">
        <p v-if="err('sku')" class="field-error">{{ err('sku') }}</p>
      </div>
      <div>
        <label class="label" for="cat">{{ $t('inventory.category') }}</label>
        <select id="cat" v-model="form.category_id" class="input">
          <option :value="null">{{ linkedPart ? $t('inventory.categoryFromPart') : $t('vehicles.choose') }}</option>
          <optgroup v-for="c in categories" :key="c.id" :label="catName(c)">
            <option :value="c.id">{{ $t('parts.allIn', { name: c.name }) }}</option>
            <option v-for="s in c.children" :key="s.id" :value="s.id">{{ s.name }}</option>
          </optgroup>
        </select>
        <p v-if="err('category_id')" class="field-error">{{ err('category_id') }}</p>
      </div>
      <div>
        <label class="label" for="brand">{{ $t('inventory.brand') }}</label>
        <select id="brand" v-model="form.brand_id" class="input">
          <option :value="null">{{ $t('inventory.noBrand') }}</option>
          <option v-for="b in brands" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="cond">{{ $t('inventory.condition') }}</label>
        <select id="cond" v-model="form.condition" class="input" required>
          <option v-for="c in conditions" :key="c" :value="c">{{ $t(`condition.${c}`) }}</option>
        </select>
        <p v-if="err('condition')" class="field-error">{{ err('condition') }}</p>
      </div>
      <div>
        <label class="label" for="price">{{ $t('inventory.price') }}</label>
        <div class="flex items-center gap-2">
          <input id="price" v-model.number="form.price" type="number" min="1" step="0.01" class="input" dir="ltr" required>
          <span class="text-sm text-slate-500">{{ locale === 'ar' ? 'د.إ' : 'AED' }}</span>
        </div>
        <p class="mt-1 text-xs text-slate-500">{{ $t('inventory.priceHelp') }}</p>
        <p v-if="err('price')" class="field-error">{{ err('price') }}</p>
      </div>
      <div v-if="creating">
        <label class="label" for="stock">{{ $t('inventory.stock') }}</label>
        <input id="stock" v-model.number="form.stock_qty" type="number" min="0" max="100000" class="input" dir="ltr" required>
        <p v-if="err('stock_qty')" class="field-error">{{ err('stock_qty') }}</p>
      </div>
      <div>
        <label class="label" for="low">{{ $t('inventory.lowStockAt') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input id="low" v-model.number="form.low_stock_threshold" type="number" min="0" max="1000" class="input" dir="ltr">
      </div>
      <div>
        <label class="label" for="warranty">{{ $t('inventory.warrantyDays') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input id="warranty" v-model.number="form.warranty_days" type="number" min="0" max="3650" class="input" dir="ltr">
      </div>
      <div>
        <label class="label" for="returns">{{ $t('inventory.returnDays') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <input id="returns" v-model.number="form.return_days" type="number" min="0" max="365" class="input" dir="ltr">
        <p class="text-xs text-slate-500">{{ $t('inventory.returnDaysHelp') }}</p>
      </div>
      <div v-if="branches.length">
        <label class="label" for="branch">{{ $t('inventory.branch') }}</label>
        <select id="branch" v-model="form.branch_id" class="input">
          <option :value="null">—</option>
          <option v-for="b in branches" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </div>
      <div>
        <label class="label" for="status">{{ $t('inventory.status') }}</label>
        <select id="status" v-model="form.status" class="input" :disabled="listing?.status === 'blocked'">
          <option v-for="s in statuses" :key="s" :value="s">{{ $t(`inventory.statuses.${s}`) }}</option>
        </select>
      </div>
      <div class="sm:col-span-2">
        <label class="label" for="desc">{{ $t('inventory.description') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <textarea id="desc" v-model="form.description" rows="3" class="input" maxlength="5000" />
      </div>
    </section>

    <section class="card space-y-3">
      <div>
        <h2 class="font-semibold">{{ $t('inventory.fitment') }}</h2>
        <p class="text-sm text-slate-600">{{ $t('inventory.fitmentHelp') }}</p>
      </div>
      <FitmentEditor v-model="fitments" :error-for="err" />
    </section>

    <p v-if="error && error.status !== 422" class="field-error">{{ error.message }}</p>
    <p v-else-if="error" class="field-error">{{ $t('inventory.fixErrors') }}</p>
    <PlanLimitNotice :error="error" />
    <div class="flex gap-2">
      <button class="btn-primary" :disabled="saving">{{ creating ? $t('inventory.create') : $t('common.save') }}</button>
      <NuxtLink to="/supplier/inventory" class="btn-ghost">{{ $t('common.cancel') }}</NuxtLink>
    </div>
  </form>
</template>
