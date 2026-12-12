<script setup lang="ts">
import { FileText, Loader2, ReceiptText, Upload, X } from 'lucide-vue-next'
import type { PurchaseInvoice, PurchaseInvoiceDetail } from '~/types/api'

/*
 * Supplier invoices (roadmap B7). Upload a photo or PDF of an invoice you received; the lines are
 * read for you to check on the next page, and only then is stock changed. Saved invoices are the
 * purchase history.
 */
definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('pinv.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const status = ref<'review' | 'saved'>(route.query.status === 'review' ? 'review' : 'saved')
const q = ref('')
const search = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(q, (v) => {
  clearTimeout(timer)
  timer = setTimeout(() => (search.value = v.trim()), 300)
})
type Reading = { enabled: boolean; used_today: number; limit: number }
const { data, pending, refresh } = await useAsyncData(
  () => `pinv-${auth.company?.id}-${status.value}-${search.value}`,
  async () => {
    const res = await api<PurchaseInvoice[]>('/purchase-invoices', { query: { status: status.value, q: search.value || undefined } })
    return {
      rows: res.data,
      counts: (res.meta.counts ?? { review: 0, saved: 0 }) as { review: number; saved: number },
      reading: (res.meta.reading ?? { enabled: false, used_today: 0, limit: 0 }) as Reading,
    }
  },
  { watch: [status, search] },
)
watch(status, (v) => router.replace({ query: { ...route.query, status: v === 'review' ? 'review' : undefined } }))
const tabs = computed(() => [
  { value: 'saved' as const, label: t('pinv.tabs.saved'), count: data.value?.counts.saved || null },
  { value: 'review' as const, label: t('pinv.tabs.review'), count: data.value?.counts.review || null },
])
const columns = computed(() => [
  { key: 'supplier', label: t('pinv.col.supplier') },
  { key: 'number', label: t('pinv.col.number') },
  { key: 'date', label: t('pinv.col.date') },
  { key: 'lines', label: t('pinv.col.lines'), align: 'end' as const },
  { key: 'total', label: t('pinv.col.total'), align: 'end' as const },
  { key: 'status', label: t('pinv.col.status') },
])
const left = computed(() => Math.max(0, (data.value?.reading.limit ?? 0) - (data.value?.reading.used_today ?? 0)))

// ── Upload ───────────────────────────────────────────────────────────────
const MAX_PHOTOS = 4
const files = ref<File[]>([])
const error = ref('')
const reading = ref(false)
const isPdf = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
function pick(e: Event) {
  error.value = ''
  const picked = Array.from((e.target as HTMLInputElement).files ?? [])
  ;(e.target as HTMLInputElement).value = ''
  const pdf = picked.find(isPdf)
  if (pdf) {
    files.value = [pdf]
    if (picked.length > 1) error.value = t('pinv.onePdf', { max: MAX_PHOTOS })
    return
  }
  if (files.value.some(isPdf)) files.value = []
  for (const f of picked) {
    if (files.value.length >= MAX_PHOTOS) break
    if (f.type.startsWith('image/')) files.value.push(f)
  }
}
async function upload() {
  reading.value = true
  error.value = ''
  try {
    const body = new FormData()
    files.value.forEach((f) => body.append('files[]', f))
    const res = await api<PurchaseInvoiceDetail>('/purchase-invoices', { method: 'POST', body })
    await navigateTo(`/purchase-invoices/${res.data.id}`)
  } catch (e) {
    const err = toApiError(e)
    error.value = Object.values(err.errors).flat()[0] ?? err.message
    refresh()
  } finally {
    reading.value = false
  }
}

const money = (v: string | null, currency: string | null) =>
  v === null ? '—' : !currency || currency === 'AED' ? formatMoney(v, locale.value) : `${currency} ${Number(v).toFixed(2)}`
</script>

<template>
  <div class="space-y-5">
    <PageHeader :title="$t('pinv.title')" :description="auth.company?.capabilities?.can_sell ? $t('pinv.introSeller') : $t('pinv.introBuyer')" />

    <section v-if="data && !data.reading.enabled" class="card text-sm">
      <h2 class="font-semibold">{{ $t('pinv.offTitle') }}</h2>
      <p class="mt-1 text-slate-600">{{ $t('pinv.offText') }}</p>
    </section>

    <form v-else-if="data" class="card space-y-3" @submit.prevent="upload">
      <h2 class="font-semibold">{{ $t('pinv.uploadTitle') }}</h2>
      <div class="flex flex-wrap items-center gap-2">
        <span v-for="(f, i) in files" :key="f.name + i" class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm">
          <FileText class="size-4 text-slate-500" aria-hidden="true" />
          <span class="max-w-48 truncate">{{ f.name }}</span>
          <button type="button" class="text-slate-500 hover:text-slate-800" :aria-label="$t('pinv.removeFile', { name: f.name })" @click="files.splice(i, 1)"><X class="size-4" aria-hidden="true" /></button>
        </span>
        <label v-if="!files.some(isPdf) && files.length < MAX_PHOTOS" class="btn-secondary cursor-pointer">
          <Upload class="size-4" aria-hidden="true" />{{ files.length ? $t('pinv.addPage') : $t('pinv.choose') }}
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple class="sr-only" :aria-label="$t('pinv.choose')" @change="pick">
        </label>
      </div>
      <p class="text-xs text-slate-500">{{ $t('pinv.tips', { max: MAX_PHOTOS }) }}</p>
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <div class="flex flex-wrap items-center gap-3">
        <button type="submit" class="btn-primary" :disabled="reading || !files.length || left === 0">
          <Loader2 v-if="reading" class="size-4 animate-spin" aria-hidden="true" />{{ reading ? $t('pinv.reading') : $t('pinv.read') }}
        </button>
        <span class="text-xs text-slate-500">{{ $t('pinv.left', { n: left, limit: data.reading.limit }) }}</span>
      </div>
      <p class="text-xs text-slate-500">{{ $t('pinv.privacy') }}</p>
    </form>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <SegmentedTabs v-model="status" :tabs="tabs" :label="$t('pinv.title')" />
      <input v-model="q" type="search" class="input max-w-xs" :placeholder="$t('pinv.search')" :aria-label="$t('pinv.search')">
    </div>

    <DataTable :columns="columns" :rows="data?.rows ?? []" :row-key="(r: PurchaseInvoice) => r.id" :row-to="(r: PurchaseInvoice) => `/purchase-invoices/${r.id}`" :loading="pending">
      <template #cell-supplier="{ row }"><span class="font-medium">{{ row.supplier_name || $t('pinv.unknownSupplier') }}</span></template>
      <template #cell-number="{ row }">{{ row.invoice_number || '—' }}</template>
      <template #cell-date="{ row }">{{ row.invoice_date ? formatDay(row.invoice_date, locale) : '—' }}</template>
      <template #cell-lines="{ row }">{{ row.lines_count }}</template>
      <template #cell-total="{ row }">{{ money(row.total, row.currency) }}</template>
      <template #cell-status="{ row }"><StatusPill :status="row.status" :label="$t(`pinv.status.${row.status}`)" /></template>
      <template #empty>
        <EmptyState :icon="ReceiptText" :title="status === 'review' ? $t('pinv.emptyReview') : $t('pinv.empty')" :description="$t('pinv.emptyHint')" />
      </template>
    </DataTable>
  </div>
</template>
