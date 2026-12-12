<script setup lang="ts">
import type { InventoryImport } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('inventory.importCsv'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const config = useRuntimeConfig()
const { token, companyId } = useSessionCookies()

const { data: imports, refresh } = await useAsyncData(() => `inv-imports-${auth.company?.id}`, async () => (await api<InventoryImport[]>('/inventory/imports')).data, {
  default: () => [] as InventoryImport[],
})

const { data: categories } = await usePartCategories()

// Poll while an import is running.
const running = computed(() => imports.value.some((i) => i.status === 'queued' || i.status === 'processing'))
let poll: ReturnType<typeof setInterval> | undefined
watch(running, (r) => {
  clearInterval(poll)
  if (r) poll = setInterval(refresh, 3000)
}, { immediate: true })
onBeforeUnmount(() => clearInterval(poll))

const file = ref<File | null>(null)
const error = ref<ApiError | null>(null)
const uploading = ref(false)
async function upload() {
  if (!file.value) return
  uploading.value = true
  error.value = null
  try {
    const body = new FormData()
    body.append('file', file.value)
    await api('/inventory/imports', { method: 'POST', body })
    file.value = null
    await refresh()
  } catch (e) {
    error.value = e as ApiError
  } finally {
    uploading.value = false
  }
}

// The template needs the auth headers, so fetch it and save as a file.
async function downloadTemplate() {
  const blob = await $fetch<Blob>('/inventory/imports/template', {
    baseURL: config.public.apiBase,
    headers: { Authorization: `Bearer ${token.value}`, 'X-Company-Id': companyId.value ?? '' },
    responseType: 'blob',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'saniyaparts-inventory-template.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}

const statusClass = { queued: 'bg-slate-100 text-slate-700', processing: 'bg-info-soft text-info', completed: 'bg-success-soft text-success', failed: 'bg-danger-soft text-danger' }
const dateFmt = (iso: string) => new Date(iso).toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE', { dateStyle: 'medium', timeStyle: 'short' })
const columns = ['sku', 'title', 'title_ar', 'category', 'brand', 'oem_number', 'condition', 'price', 'stock_qty', 'warranty_days', 'low_stock_threshold', 'description', 'status', 'fitments']
const required = ['title', 'condition', 'price', 'stock_qty']
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <NuxtLink to="/supplier/inventory" class="text-sm text-brand-600 hover:underline">‹ {{ $t('nav.inventory') }}</NuxtLink>
    <h1 class="text-2xl font-semibold">{{ $t('inventory.importCsv') }}</h1>

    <section class="card space-y-3 text-sm">
      <p>{{ $t('inventory.importHelp') }}</p>
      <ul class="list-disc space-y-1 ps-5 text-slate-600">
        <li>{{ $t('inventory.importMatch') }}</li>
        <li>{{ $t('inventory.importStock') }}</li>
        <li>{{ $t('inventory.importCategory') }}</li>
        <li>
          {{ $t('inventory.importConditions') }}
          <code v-for="c in PART_CONDITIONS" :key="c" class="mx-0.5 rounded bg-slate-100 px-1 text-xs" dir="ltr">{{ c }}</code>
        </li>
        <li>{{ $t('inventory.importFitments') }} <code class="rounded bg-slate-100 px-1 text-xs" dir="ltr">Toyota|Land Cruiser|J200|1UR-FE|2012|2021</code></li>
      </ul>
      <p class="text-xs text-slate-500" dir="ltr">
        <template v-for="(c, i) in columns" :key="c"><span :class="required.includes(c) && 'font-semibold text-slate-800'">{{ c }}</span>{{ i < columns.length - 1 ? ', ' : '' }}</template>
      </p>
      <details>
        <summary class="cursor-pointer text-brand-600">{{ $t('inventory.categoryCodes') }}</summary>
        <div class="mt-2 grid max-h-72 gap-x-6 gap-y-1 overflow-auto text-xs sm:grid-cols-2">
          <template v-for="c in categories" :key="c.id">
            <p class="pt-2 font-semibold">{{ c.name }} <code class="font-normal text-slate-500" dir="ltr">{{ c.slug }}</code></p>
            <p v-for="s in c.children" :key="s.id" class="ps-3">{{ s.name }} <code class="text-slate-500" dir="ltr">{{ s.slug }}</code></p>
          </template>
        </div>
      </details>
      <button type="button" class="btn-ghost" @click="downloadTemplate">{{ $t('inventory.downloadTemplate') }}</button>
    </section>

    <form class="card space-y-3" @submit.prevent="upload">
      <label class="label" for="csv">{{ $t('inventory.csvFile') }}</label>
      <input id="csv" type="file" accept=".csv,text/csv" class="block text-sm" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null">
      <p v-if="error" class="field-error">{{ error.first('file') ?? error.message }}</p>
      <PlanLimitNotice :error="error" />
      <button class="btn-primary" :disabled="!file || uploading || running">{{ running ? $t('inventory.importRunning') : $t('inventory.upload') }}</button>
    </form>

    <section v-if="imports.length" class="space-y-3">
      <h2 class="font-semibold">{{ $t('inventory.recentImports') }}</h2>
      <div v-for="i in imports" :key="i.id" class="card space-y-2 text-sm">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium" dir="ltr">{{ i.original_name }}</span>
          <span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass[i.status]">{{ $t(`inventory.importStatus.${i.status}`) }}</span>
          <span class="ms-auto text-xs text-slate-500">{{ i.uploaded_by }} · {{ dateFmt(i.created_at) }}</span>
        </div>
        <p v-if="i.status === 'completed' || i.status === 'failed'" class="text-slate-600">
          {{ $t('inventory.importResult', { total: i.total_rows, created: i.created_count, updated: i.updated_count, failed: i.failed_count }) }}
        </p>
        <NuxtLink v-if="i.suggested_count" to="/supplier/inventory/matches" class="inline-block text-brand-600 hover:underline">{{ $t('match.fromImport', i.suggested_count) }}</NuxtLink>
        <details v-if="i.errors.length">
          <summary class="cursor-pointer text-danger">{{ $t('inventory.importErrors', { n: i.errors.length }) }}</summary>
          <ul class="mt-2 max-h-60 space-y-1 overflow-auto text-xs" dir="ltr">
            <li v-for="(e, k) in i.errors" :key="k"><span class="font-mono text-slate-500">{{ e.line ? `#${e.line}` : '' }}</span> {{ e.message }}</li>
          </ul>
        </details>
      </div>
    </section>
  </div>
</template>
