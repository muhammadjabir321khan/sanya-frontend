<script setup lang="ts">
import { AlertTriangle, ArrowLeft, FileText, Plus, Search, Trash2 } from 'lucide-vue-next'
import type { Listing, PurchaseInvoiceDetail, PurchaseInvoiceTarget, StockItem } from '~/types/api'

/*
 * Check a supplier invoice that was read for you (roadmap B7): fix the header and lines, choose
 * where each line goes (one of your listings or stock-list parts, or history only), then save.
 * Stock changes only when you save. A saved invoice is shown read-only.
 */
definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, locale } = useI18n()
const api = useApi()
const route = useRoute()
const id = computed(() => String(route.params.id))
const config = useRuntimeConfig()
const { token, companyId } = useSessionCookies()

const { data: invoice, error: loadError } = await useAsyncData(() => `pinv-${id.value}`, async () => (await api<PurchaseInvoiceDetail>(`/purchase-invoices/${id.value}`)).data)
useSeoMeta({ title: () => invoice.value?.invoice_number ? t('pinv.titleN', { n: invoice.value.invoice_number }) : t('pinv.title'), robots: 'noindex' })
const review = computed(() => invoice.value?.status === 'review')

// ── The editable copy ────────────────────────────────────────────────────
type Row = { key: number; description: string; oem_number: string; quantity: number; unit_price: string; line_total: string; target: string; options: PurchaseInvoiceTarget[]; q: string; searching: boolean }
const head = reactive({ supplier_name: '', invoice_number: '', invoice_date: '', currency: '', subtotal: '', vat: '', total: '' })
const rows = ref<Row[]>([])
let nextKey = 0
const dedupe = (list: PurchaseInvoiceTarget[]) => list.filter((o, i) => list.findIndex((x) => x.key === o.key) === i)
function load(inv: PurchaseInvoiceDetail) {
  Object.assign(head, {
    supplier_name: inv.supplier_name ?? '', invoice_number: inv.invoice_number ?? '', invoice_date: inv.invoice_date ?? '', currency: inv.currency ?? '',
    subtotal: inv.subtotal ?? '', vat: inv.vat ?? '', total: inv.total ?? '',
  })
  rows.value = inv.lines.map((l) => ({
    key: nextKey++, description: l.description, oem_number: l.oem_number ?? '', quantity: l.quantity, unit_price: l.unit_price ?? '', line_total: l.line_total ?? '',
    target: l.target?.key ?? '', options: dedupe([...(l.target ? [l.target] : []), ...l.candidates]), q: '', searching: false,
  }))
}
watch(invoice, (v) => v && load(v), { immediate: true })

function addRow() {
  rows.value.push({ key: nextKey++, description: '', oem_number: '', quantity: 1, unit_price: '', line_total: '', target: '', options: [], q: '', searching: false })
}

/** Find another of your own parts for a line: listings (sellers) and stock-list parts (buyers). */
async function find(row: Row) {
  const term = row.q.trim()
  if (term.length < 2 || !invoice.value) return
  row.searching = true
  try {
    const found: PurchaseInvoiceTarget[] = []
    if (invoice.value.targets.listings) {
      const res = await api<Listing[]>('/inventory', { query: { q: term } }).catch(() => ({ data: [] as Listing[] }))
      found.push(...res.data.slice(0, 5).map((l) => ({ key: `listing:${l.id}`, kind: 'listing' as const, name: l.title, oem_number: l.oem_number, stock: l.stock_qty })))
    }
    if (invoice.value.targets.stock) {
      const res = await api<StockItem[]>('/stock-items', { query: { q: term } }).catch(() => ({ data: [] as StockItem[] }))
      found.push(...res.data.filter((i) => i.source === 'count').slice(0, 5).map((i) => ({ key: `stock:${i.id}`, kind: 'stock' as const, name: i.name, oem_number: i.oem_number, stock: i.stock })))
    }
    row.options = dedupe([...row.options, ...found])
    if (found.length && !row.target) row.target = found[0]!.key
  } finally {
    row.searching = false
  }
}

const num = (v: string | number) => (v === '' || v === null ? null : Number(v))
const linesSum = computed(() => rows.value.reduce((s, r) => s + (num(r.line_total) ?? 0), 0))
/** The lines don't add up to the subtotal (or the total, when there is no subtotal). */
const mismatch = computed(() => {
  const expected = num(head.subtotal) ?? num(head.total)
  return expected !== null && rows.value.length > 0 && Math.abs(expected - linesSum.value) > 0.05 ? expected : null
})
const receiving = computed(() => rows.value.filter((r) => r.target).length)

const saving = ref(false)
const failure = ref('')
const fieldErrors = ref<Record<string, string[]>>({})
async function save() {
  saving.value = true
  failure.value = ''
  fieldErrors.value = {}
  try {
    const res = await api<PurchaseInvoiceDetail>(`/purchase-invoices/${id.value}/save`, {
      method: 'POST',
      body: {
        supplier_name: head.supplier_name.trim() || null, invoice_number: head.invoice_number.trim() || null, invoice_date: head.invoice_date || null,
        currency: head.currency.trim() || null, subtotal: num(head.subtotal), vat: num(head.vat), total: num(head.total),
        lines: rows.value.map((r) => ({
          description: r.description.trim(), oem_number: r.oem_number.trim() || null, quantity: Number(r.quantity),
          unit_price: num(r.unit_price), line_total: num(r.line_total), target: r.target || null,
        })),
      },
    })
    invoice.value = res.data
    window.scrollTo({ top: 0 })
  } catch (e) {
    const err = toApiError(e)
    fieldErrors.value = err.errors
    failure.value = Object.values(err.errors).flat()[0] ?? err.message
  } finally {
    saving.value = false
  }
}
const lineError = (i: number) => Object.entries(fieldErrors.value).find(([k]) => k.startsWith(`lines.${i}.`))?.[1]?.[0]

async function discard() {
  if (!confirm(t('pinv.discardConfirm'))) return
  try {
    await api(`/purchase-invoices/${id.value}`, { method: 'DELETE' })
    await navigateTo('/purchase-invoices?status=review')
  } catch (e) {
    failure.value = toApiError(e).message
  }
}

// ── The uploaded pages (private: fetched with the session, shown from memory) ──
const pages = ref<{ page: number; type: 'image' | 'pdf'; url: string | null }[]>([])
async function fetchFile(page: number): Promise<string> {
  const blob = await $fetch<Blob>(`/purchase-invoices/${id.value}/files/${page}`, {
    baseURL: config.public.apiBase,
    responseType: 'blob',
    headers: { ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}), ...(companyId.value ? { 'X-Company-Id': companyId.value } : {}) },
  })
  return URL.createObjectURL(blob)
}
onMounted(async () => {
  pages.value = (invoice.value?.files ?? []).map((f) => ({ ...f, url: null }))
  for (const p of pages.value) if (p.type === 'image') p.url = await fetchFile(p.page).catch(() => null)
})
onBeforeUnmount(() => pages.value.forEach((p) => p.url && URL.revokeObjectURL(p.url)))
async function openPdf(p: { page: number; url: string | null }) {
  p.url ??= await fetchFile(p.page)
  const a = document.createElement('a')
  a.href = p.url
  a.download = `invoice-${head.invoice_number || id.value}.pdf`
  a.click()
}

const money = (v: string | number | null) => {
  if (v === null || v === '') return '—'
  const cur = invoice.value?.currency
  return !cur || cur === 'AED' ? formatMoney(v, locale.value) : `${cur} ${Number(v).toFixed(2)}`
}
const optionLabel = (o: PurchaseInvoiceTarget) => `${t(`pinv.kind.${o.kind}`)}: ${o.name}${o.oem_number ? ` · ${o.oem_number}` : ''} (${t('pinv.inStock', { n: o.stock })})`
const ids = { supplier: useId(), number: useId(), date: useId(), currency: useId(), subtotal: useId(), vat: useId(), total: useId() }
</script>

<template>
  <div class="space-y-5">
    <NuxtLink to="/purchase-invoices" class="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900"><ArrowLeft class="size-4 rtl:rotate-180" aria-hidden="true" />{{ $t('pinv.back') }}</NuxtLink>

    <p v-if="loadError" class="card text-sm text-slate-600">{{ $t('pinv.notFound') }}</p>

    <template v-else-if="invoice">
      <PageHeader :title="invoice.supplier_name || $t('pinv.unknownSupplier')" :description="review ? $t('pinv.reviewIntro') : $t('pinv.savedIntro', { name: invoice.saved_by ?? '—', when: formatDate(invoice.saved_at!, locale) })">
        <template #actions><StatusPill :status="invoice.status" :label="$t(`pinv.status.${invoice.status}`)" /></template>
      </PageHeader>

      <div v-if="invoice.duplicate_of" class="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-soft p-3 text-sm text-warning" role="status">
        <AlertTriangle class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{{ $t('pinv.duplicate') }} <NuxtLink :to="`/purchase-invoices/${invoice.duplicate_of.id}`" class="underline">{{ $t('pinv.openOther') }}</NuxtLink></span>
      </div>
      <div v-if="review && invoice.note" class="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">
        <AlertTriangle class="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" /><span><strong>{{ $t('pinv.readerNote') }}</strong> {{ invoice.note }}</span>
      </div>

      <section v-if="pages.length" class="flex flex-wrap gap-3" :aria-label="$t('pinv.pages')">
        <template v-for="p in pages" :key="p.page">
          <a v-if="p.type === 'image' && p.url" :href="p.url" target="_blank" rel="noopener" class="block size-28 overflow-hidden rounded-xl border border-slate-200">
            <img :src="p.url" :alt="$t('pinv.pageN', { n: p.page })" class="size-full object-cover">
          </a>
          <button v-else-if="p.type === 'pdf'" type="button" class="btn-secondary" @click="openPdf(p)"><FileText class="size-4" aria-hidden="true" />{{ $t('pinv.downloadPdf') }}</button>
        </template>
      </section>

      <!-- Header -->
      <section class="card">
        <div v-if="review" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="sm:col-span-2"><label class="label" :for="ids.supplier">{{ $t('pinv.col.supplier') }}</label><input :id="ids.supplier" v-model="head.supplier_name" class="input" maxlength="150"></div>
          <div><label class="label" :for="ids.number">{{ $t('pinv.col.number') }}</label><input :id="ids.number" v-model="head.invoice_number" class="input" maxlength="60"></div>
          <div><label class="label" :for="ids.date">{{ $t('pinv.col.date') }}</label><input :id="ids.date" v-model="head.invoice_date" type="date" class="input"></div>
          <div><label class="label" :for="ids.currency">{{ $t('pinv.currency') }}</label><input :id="ids.currency" v-model="head.currency" class="input uppercase" maxlength="3" placeholder="AED"></div>
          <div><label class="label" :for="ids.subtotal">{{ $t('pinv.subtotal') }}</label><input :id="ids.subtotal" v-model="head.subtotal" type="number" step="0.01" min="0" class="input"></div>
          <div><label class="label" :for="ids.vat">{{ $t('pinv.vat') }}</label><input :id="ids.vat" v-model="head.vat" type="number" step="0.01" min="0" class="input"></div>
          <div><label class="label" :for="ids.total">{{ $t('pinv.col.total') }}</label><input :id="ids.total" v-model="head.total" type="number" step="0.01" min="0" class="input"></div>
        </div>
        <dl v-else class="grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div><dt class="text-slate-500">{{ $t('pinv.col.number') }}</dt><dd class="font-medium">{{ invoice.invoice_number || '—' }}</dd></div>
          <div><dt class="text-slate-500">{{ $t('pinv.col.date') }}</dt><dd class="font-medium">{{ invoice.invoice_date ? formatDay(invoice.invoice_date, locale) : '—' }}</dd></div>
          <div><dt class="text-slate-500">{{ $t('pinv.subtotal') }}</dt><dd class="font-medium">{{ money(invoice.subtotal) }}</dd></div>
          <div><dt class="text-slate-500">{{ $t('pinv.vat') }}</dt><dd class="font-medium">{{ money(invoice.vat) }}</dd></div>
          <div><dt class="text-slate-500">{{ $t('pinv.col.total') }}</dt><dd class="font-medium">{{ money(invoice.total) }}</dd></div>
          <div><dt class="text-slate-500">{{ $t('pinv.uploadedBy') }}</dt><dd class="font-medium">{{ invoice.uploaded_by ?? '—' }}</dd></div>
        </dl>
      </section>

      <!-- Lines: editable while in review -->
      <section v-if="review" class="space-y-3" :aria-label="$t('pinv.lines')">
        <h2 class="font-semibold">{{ $t('pinv.lines') }}</h2>
        <div v-for="(r, i) in rows" :key="r.key" class="card space-y-3" :data-testid="`line-${i}`">
          <div class="grid gap-3 sm:grid-cols-12">
            <div class="sm:col-span-5"><label class="label" :for="`d${r.key}`">{{ $t('pinv.description') }}</label><input :id="`d${r.key}`" v-model="r.description" class="input" maxlength="200" required></div>
            <div class="sm:col-span-3"><label class="label" :for="`o${r.key}`">{{ $t('pinv.oem') }}</label><input :id="`o${r.key}`" v-model="r.oem_number" class="input" maxlength="60"></div>
            <div class="sm:col-span-1"><label class="label" :for="`q${r.key}`">{{ $t('pinv.qty') }}</label><input :id="`q${r.key}`" v-model.number="r.quantity" type="number" min="1" max="100000" class="input" required></div>
            <div class="sm:col-span-1"><label class="label" :for="`u${r.key}`">{{ $t('pinv.unitPrice') }}</label><input :id="`u${r.key}`" v-model="r.unit_price" type="number" step="0.01" min="0" class="input"></div>
            <div class="sm:col-span-2"><label class="label" :for="`t${r.key}`">{{ $t('pinv.lineTotal') }}</label><input :id="`t${r.key}`" v-model="r.line_total" type="number" step="0.01" min="0" class="input"></div>
          </div>
          <div class="flex flex-wrap items-end gap-3">
            <div class="min-w-64 flex-1">
              <label class="label" :for="`g${r.key}`">{{ $t('pinv.receiveInto') }}</label>
              <select :id="`g${r.key}`" v-model="r.target" class="input">
                <option value="">{{ $t('pinv.historyOnly') }}</option>
                <option v-for="o in r.options" :key="o.key" :value="o.key">{{ optionLabel(o) }}</option>
              </select>
            </div>
            <form class="flex items-end gap-2" @submit.prevent="find(r)">
              <div><label class="label" :for="`s${r.key}`">{{ $t('pinv.findPart') }}</label><input :id="`s${r.key}`" v-model="r.q" type="search" class="input w-48" :placeholder="$t('pinv.findPlaceholder')"></div>
              <button type="submit" class="btn-secondary" :disabled="r.searching || r.q.trim().length < 2" :aria-label="$t('pinv.findPart')"><Search class="size-4" aria-hidden="true" /></button>
            </form>
            <button type="button" class="btn-ghost text-danger" :aria-label="$t('pinv.removeLine', { n: i + 1 })" @click="rows.splice(i, 1)"><Trash2 class="size-4" aria-hidden="true" /></button>
          </div>
          <p v-if="lineError(i)" class="field-error" role="alert">{{ lineError(i) }}</p>
        </div>
        <button type="button" class="btn-ghost" @click="addRow"><Plus class="size-4" aria-hidden="true" />{{ $t('pinv.addLine') }}</button>

        <p v-if="mismatch !== null" class="flex items-start gap-2 text-sm text-warning" role="status">
          <AlertTriangle class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ $t('pinv.mismatch', { lines: money(linesSum), expected: money(mismatch) }) }}
        </p>
        <p v-if="failure" class="field-error" role="alert">{{ failure }}</p>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class="btn-primary" :disabled="saving || !rows.length" @click="save">{{ receiving ? $t('pinv.saveReceive', { n: receiving }, receiving) : $t('pinv.saveHistory') }}</button>
          <button type="button" class="btn-ghost text-danger" :disabled="saving" @click="discard">{{ $t('pinv.discard') }}</button>
          <span class="text-xs text-slate-500">{{ $t('pinv.saveHint') }}</span>
        </div>
      </section>

      <!-- Saved: where each line went -->
      <section v-else class="card overflow-x-auto p-0" :aria-label="$t('pinv.lines')">
        <table class="w-full text-sm">
          <thead class="border-b border-slate-200 text-start text-slate-500">
            <tr>
              <th class="px-4 py-2 text-start font-medium">{{ $t('pinv.description') }}</th>
              <th class="px-4 py-2 text-end font-medium">{{ $t('pinv.qty') }}</th>
              <th class="px-4 py-2 text-end font-medium">{{ $t('pinv.unitPrice') }}</th>
              <th class="px-4 py-2 text-end font-medium">{{ $t('pinv.lineTotal') }}</th>
              <th class="px-4 py-2 text-start font-medium">{{ $t('pinv.receivedInto') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in invoice.lines" :key="l.id" class="border-b border-slate-100 last:border-0">
              <td class="px-4 py-2"><span class="font-medium">{{ l.description }}</span><span v-if="l.oem_number" class="block text-xs text-slate-500">{{ l.oem_number }}</span></td>
              <td class="px-4 py-2 text-end">{{ l.quantity }}</td>
              <td class="px-4 py-2 text-end">{{ money(l.unit_price) }}</td>
              <td class="px-4 py-2 text-end">{{ money(l.line_total) }}</td>
              <td class="px-4 py-2">{{ l.target ? `${$t(`pinv.kind.${l.target.kind}`)}: ${l.target.name}` : $t('pinv.historyOnlyShort') }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
