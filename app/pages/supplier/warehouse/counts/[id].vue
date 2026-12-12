<script setup lang="ts">
import type { StockCountDetail, StockCountLineRow } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

// Stock count sheet (roadmap A6): enter what is on the shelf, give a reason for each
// difference, then apply. Only the differences are applied, so sales made meanwhile are kept.
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
const route = useRoute()
const api = useApi()
const auth = useAuthStore()
const id = computed(() => String(route.params.id))

const { data: count, refresh } = await useAsyncData(`stock-count-${id.value}`, async () => (await api<StockCountDetail>(`/supplier/warehouse/counts/${id.value}`)).data)
useSeoMeta({ title: () => count.value?.number ?? t('wh.views.counts'), robots: 'noindex' })

const editable = computed(() => count.value?.status === 'open' && auth.can('inventory.manage'))
const draft = ref<Record<string, { counted: string; reason: string }>>({})
watch(count, (c) => {
  draft.value = Object.fromEntries((c?.lines ?? []).map((l) => [l.listing.id, { counted: l.counted === null ? '' : String(l.counted), reason: l.reason ?? '' }]))
}, { immediate: true })

const varianceOf = (l: StockCountLineRow) => {
  const v = draft.value[l.listing.id]?.counted
  return v === '' || v === undefined ? null : Number(v) - l.expected
}
const progress = computed(() => {
  const lines = count.value?.lines ?? []
  return { done: lines.filter((l) => draft.value[l.listing.id]?.counted !== '').length, total: lines.length, diff: lines.filter((l) => (varianceOf(l) ?? 0) !== 0).length }
})

const busy = ref(false)
const error = ref('')
const notice = ref('')
async function save(quiet = false) {
  if (!count.value) return
  const lines = count.value.lines.map((l) => {
    const d = draft.value[l.listing.id]!
    return { listing_id: l.listing.id, counted: d.counted === '' ? null : Number(d.counted), reason: d.reason || null }
  })
  const res = await api<StockCountDetail>(`/supplier/warehouse/counts/${id.value}/lines`, { method: 'PUT', body: { lines } })
  count.value = res.data
  if (!quiet) notice.value = t('wh.saved')
}
async function run(action: 'save' | 'apply' | 'cancel') {
  if (action === 'cancel' && !confirm(t('wh.cancelConfirm'))) return
  if (action === 'apply' && !confirm(t('wh.applyConfirm', { n: progress.value.diff }))) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    if (action === 'save') await save()
    else {
      if (action === 'apply') await save(true)
      count.value = (await api<StockCountDetail>(`/supplier/warehouse/counts/${id.value}/${action}`, { method: 'POST' })).data
      notice.value = t(action === 'apply' ? 'wh.applied' : 'wh.cancelled')
    }
  } catch (e) {
    const err = e as ApiError
    error.value = Object.values(err.errors ?? {}).flat()[0] ?? err.message
    await refresh()
  } finally {
    busy.value = false
  }
}
const date = (iso: string) => new Date(iso).toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div v-if="count" class="space-y-4">
    <NuxtLink to="/supplier/warehouse?view=counts" class="text-sm text-brand-600 hover:underline">← {{ $t('wh.backToCounts') }}</NuxtLink>
    <PageHeader :title="$t('wh.countTitle', { n: count.number })" :description="$t('wh.countIntro')">
      <template #actions>
        <StatusPill :status="count.status" :label="$t(`wh.status.${count.status}`)" />
      </template>
    </PageHeader>

    <div class="card flex flex-wrap gap-x-6 gap-y-1 text-sm">
      <span>{{ $t('wh.branch') }}: <strong>{{ count.branch?.name ?? $t('wh.main') }}</strong></span>
      <span>{{ $t('wh.countedOf', { done: progress.done, total: progress.total }) }}</span>
      <span>{{ $t('wh.differences', { n: progress.diff }) }}</span>
      <span class="text-slate-500">{{ count.by }} · {{ date(count.created_at) }}</span>
      <span v-if="count.applied_at" class="text-slate-500">{{ $t('wh.appliedAt', { date: date(count.applied_at) }) }}</span>
      <p v-if="count.note" class="w-full text-slate-600">{{ count.note }}</p>
    </div>

    <p v-if="notice" class="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{{ notice }}</p>
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>

    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm">
        <caption class="sr-only">{{ $t('wh.countTitle', { n: count.number }) }}</caption>
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th scope="col" class="px-4 py-2 text-start font-medium">{{ $t('wh.part') }}</th>
            <th scope="col" class="px-4 py-2 text-start font-medium">{{ $t('wh.bin') }}</th>
            <th scope="col" class="px-4 py-2 text-end font-medium">{{ $t('wh.expected') }}</th>
            <th scope="col" class="px-4 py-2 text-end font-medium">{{ $t('wh.counted') }}</th>
            <th scope="col" class="px-4 py-2 text-end font-medium">{{ $t('wh.difference') }}</th>
            <th scope="col" class="px-4 py-2 text-start font-medium">{{ $t('wh.reason') }}</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="l in count.lines" :key="l.listing.id">
            <td class="px-4 py-2">
              <span class="font-medium text-slate-900">{{ l.listing.title }}</span>
              <span class="block text-xs text-slate-500" dir="ltr">{{ [l.listing.sku, l.listing.oem_number].filter(Boolean).join(' · ') }}</span>
            </td>
            <td class="px-4 py-2 font-mono" dir="ltr">{{ l.bin_location ?? '—' }}</td>
            <td class="px-4 py-2 text-end tabular-nums">{{ l.expected }}</td>
            <td class="px-4 py-2 text-end">
              <input v-if="editable" v-model="draft[l.listing.id]!.counted" type="number" min="0" class="input ms-auto w-24 text-end" :aria-label="$t('wh.countedFor', { part: l.listing.title })">
              <span v-else class="tabular-nums">{{ l.counted ?? '—' }}</span>
            </td>
            <td class="px-4 py-2 text-end font-medium tabular-nums" :class="(varianceOf(l) ?? 0) > 0 ? 'text-success' : (varianceOf(l) ?? 0) < 0 ? 'text-danger' : 'text-slate-400'" dir="ltr">
              {{ varianceOf(l) === null ? '—' : (varianceOf(l)! > 0 ? '+' : '') + varianceOf(l) }}
            </td>
            <td class="px-4 py-2">
              <select v-if="editable && (varianceOf(l) ?? 0) !== 0" v-model="draft[l.listing.id]!.reason" class="input w-40" :aria-label="$t('wh.reasonFor', { part: l.listing.title })">
                <option value="">{{ $t('wh.chooseReason') }}</option>
                <option v-for="r in count.reasons" :key="r" :value="r">{{ $t(`wh.reasons.${r}`) }}</option>
              </select>
              <span v-else-if="l.reason">{{ $t(`wh.reasons.${l.reason}`) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="editable" class="flex flex-wrap gap-2">
      <button type="button" class="btn-secondary" :disabled="busy" @click="run('save')">{{ $t('wh.saveProgress') }}</button>
      <button type="button" class="btn-primary" :disabled="busy || progress.done < progress.total" @click="run('apply')">{{ $t('wh.apply') }}</button>
      <button type="button" class="btn-ghost ms-auto" :disabled="busy" @click="run('cancel')">{{ $t('wh.cancelCount') }}</button>
    </div>
    <p class="text-xs text-slate-500">{{ $t('wh.countNote') }}</p>
  </div>
</template>
