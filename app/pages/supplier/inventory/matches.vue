<script setup lang="ts">
import { ArrowLeft, Check, Link2, RefreshCw, X } from 'lucide-vue-next'
import type { CatalogueMatchRow, Pagination } from '~/types/api'

// Catalogue matching (roadmap A10): link listings to our catalogue so buyers find them by part
// number, cross-reference and car. Nothing is linked until the supplier accepts.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t } = useI18n()
useSeoMeta({ title: () => t('match.title'), robots: 'noindex' })

const api = useApi()
const auth = useAuthStore()
const page = ref(1)
const { data, pending, refresh } = await useAsyncData(
  () => `catalogue-matches-${auth.company?.id}`,
  async () => {
    const res = await api<CatalogueMatchRow[]>('/supplier/catalogue-matches', { query: { page: page.value } })
    return { rows: res.data, pagination: res.meta.pagination as Pagination, unlinked: res.meta.unlinked as number }
  },
  { watch: [() => auth.company?.id] },
)
const go = (p: number) => { page.value = p; refresh() }

const busy = ref<string | null>(null)
const notice = ref('')
const error = ref('')
async function act(key: string, path: string, message: string) {
  busy.value = key
  error.value = ''
  try {
    await api(path, { method: 'POST' })
    notice.value = message
    await refresh()
  } catch (e) {
    error.value = toApiError(e).message
  } finally {
    busy.value = null
  }
}
const accept = (row: CatalogueMatchRow, id: number) => act(`a${id}`, `/supplier/catalogue-matches/${id}/accept`, t('match.linked', { title: row.listing.title }))
const reject = (id: number) => act(`r${id}`, `/supplier/catalogue-matches/${id}/reject`, t('match.removed'))
const none = (row: CatalogueMatchRow) => act(`n${row.listing.id}`, `/supplier/catalogue-matches/listings/${row.listing.id}/reject-all`, t('match.removed'))
async function findMore() {
  busy.value = 'refresh'
  error.value = ''
  try {
    const res = await api<{ waiting: number }>('/supplier/catalogue-matches/refresh', { method: 'POST' })
    notice.value = res.data.waiting ? t('match.found', res.data.waiting) : t('match.noneFound')
    page.value = 1
    await refresh()
  } catch (e) {
    error.value = toApiError(e).message
  } finally {
    busy.value = null
  }
}
const reasonText = (r: CatalogueMatchRow['suggestions'][number]['reasons'][number]) => t(`match.reasons.${r.code}`, { detail: r.detail ?? '' })
</script>

<template>
  <div class="space-y-4">
    <NuxtLink to="/supplier/inventory" class="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft class="size-4 rtl:-scale-x-100" />{{ $t('nav.inventory') }}</NuxtLink>
    <PageHeader :title="$t('match.title')" :description="$t('match.intro')">
      <template #actions>
        <button type="button" class="btn-secondary" :disabled="busy === 'refresh'" @click="findMore">
          <RefreshCw class="size-4" :class="{ 'animate-spin': busy === 'refresh' }" aria-hidden="true" />{{ $t('match.findMore') }}
        </button>
      </template>
    </PageHeader>

    <p v-if="notice" class="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{{ notice }}</p>
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <p v-if="data" class="text-sm text-slate-600">{{ $t('match.toReview', data.pagination.total) }} · {{ $t('match.unlinked', data.unlinked) }}</p>

    <EmptyState v-if="data && !data.rows.length && !pending" :icon="Link2" :title="$t('match.empty')" :description="$t('match.emptyHelp')" />

    <article v-for="row in data?.rows ?? []" :key="row.listing.id" class="card space-y-3 text-sm">
      <header class="flex flex-wrap items-start gap-2">
        <div class="min-w-0 flex-1">
          <p class="text-xs text-slate-500">{{ $t('match.yourListing') }}</p>
          <NuxtLink :to="`/supplier/inventory/${row.listing.id}`" class="font-semibold text-slate-900 hover:underline">{{ row.listing.title }}</NuxtLink>
          <p class="text-xs text-slate-500">
            <span v-if="row.listing.oem_number" dir="ltr" class="font-mono">{{ row.listing.oem_number }} · </span>{{ [row.listing.category, row.listing.brand, row.listing.sku].filter(Boolean).join(' · ') }}
          </p>
        </div>
        <button type="button" class="btn-ghost text-xs" :disabled="!!busy" @click="none(row)">{{ $t('match.noneRight') }}</button>
      </header>
      <ul class="divide-y divide-slate-100 rounded-xl border border-slate-200">
        <li v-for="s in row.suggestions" :key="s.id" class="flex flex-wrap items-center gap-3 p-3">
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2">
              <span class="font-medium text-slate-900">{{ s.part.name }}</span>
              <StatusPill :status="s.strength === 'strong' ? 'approved' : 'pending'" :label="$t(`match.strength.${s.strength}`)" />
            </p>
            <p class="text-xs text-slate-500">
              <span v-if="s.part.oem_number" dir="ltr" class="font-mono">{{ s.part.oem_number }} · </span>{{ [s.part.category, s.part.brand].filter(Boolean).join(' · ') }}
            </p>
            <p class="mt-1 text-xs text-slate-600">{{ s.reasons.map(reasonText).join(' · ') }}</p>
          </div>
          <div class="flex gap-1">
            <button type="button" class="btn-primary text-sm" :disabled="!!busy" :aria-label="$t('match.acceptFor', { part: s.part.name, title: row.listing.title })" @click="accept(row, s.id)"><Check class="size-4" aria-hidden="true" />{{ $t('match.accept') }}</button>
            <button type="button" class="btn-ghost text-sm" :disabled="!!busy" :aria-label="$t('match.rejectFor', { part: s.part.name, title: row.listing.title })" @click="reject(s.id)"><X class="size-4" aria-hidden="true" />{{ $t('match.reject') }}</button>
          </div>
        </li>
      </ul>
    </article>

    <div v-if="data && data.pagination.last_page > 1" class="flex items-center justify-center gap-2">
      <button type="button" class="btn-ghost" :disabled="page <= 1" @click="go(page - 1)">{{ $t('common.previous') }}</button>
      <span class="text-sm text-slate-500">{{ page }} / {{ data.pagination.last_page }}</span>
      <button type="button" class="btn-ghost" :disabled="page >= data.pagination.last_page" @click="go(page + 1)">{{ $t('common.next') }}</button>
    </div>
    <p class="text-xs text-slate-500">{{ $t('match.note') }}</p>
  </div>
</template>
