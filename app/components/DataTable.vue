<script setup lang="ts" generic="T">
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { TableColumn as Column, TableSort as Sort } from '~/utils/table'

/**
 * The portal's data table: a toolbar (tabs, search, filters), a sticky header with sortable
 * columns, hoverable rows that open a record, a loading state, an empty state and a footer with
 * the range shown and page buttons. Sorting and paging are done by the API: the table only
 * reports what the user asked for (v-model:sort, @page).
 *
 * Cells are slots named after the column (#cell-total="{ row }"); without one the raw value of
 * row[key] is shown. Use #row-after for an inline row under a record (e.g. a quick edit form).
 */
interface Meta { current_page: number; last_page: number; per_page?: number; total: number }

const props = withDefaults(
  defineProps<{
    columns: Column[]
    rows: T[] | null | undefined
    rowKey: (row: T) => string | number
    rowTo?: (row: T) => string | undefined
    loading?: boolean
    meta?: Meta | null
    caption?: string
    emptyTitle?: string
    emptyText?: string
    emptyIcon?: Component
  }>(),
  { loading: false },
)
const sort = defineModel<Sort | null>('sort', { default: null })
const emit = defineEmits<{ page: [page: number] }>()
const { locale } = useI18n()

const alignClass = { start: 'text-start', end: 'text-end', center: 'text-center' }
const hideClass = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell' }
const cellClass = (c: Column) => [alignClass[c.align ?? 'start'], c.hideBelow ? hideClass[c.hideBelow] : '', c.class]

function toggleSort(c: Column) {
  if (!c.sortable) return
  if (sort.value?.key === c.key) sort.value = { key: c.key, dir: sort.value.dir === 'asc' ? 'desc' : 'asc' }
  else sort.value = { key: c.key, dir: c.firstDir ?? 'asc' }
}
const ariaSort = (c: Column) => (sort.value?.key === c.key ? (sort.value.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined)

// The whole row opens the record; clicks on links, buttons and fields inside it still work.
const router = useRouter()
function open(row: T, e: MouseEvent) {
  const to = props.rowTo?.(row)
  if (!to || (e.target as HTMLElement).closest('a,button,input,select,textarea,label')) return
  if (e.metaKey || e.ctrlKey) window.open(router.resolve(to).href, '_blank')
  else router.push(to)
}

const showSkeleton = computed(() => props.loading && !props.rows?.length)
const isEmpty = computed(() => !props.loading && props.rows && !props.rows.length)

const n = (v: number) => v.toLocaleString(locale.value === 'ar' ? 'ar-AE-u-nu-latn' : 'en-AE')
const range = computed(() => {
  const m = props.meta
  if (!m || !m.total) return null
  const per = m.per_page ?? props.rows?.length ?? 0
  const from = (m.current_page - 1) * per + 1
  return { from, to: Math.min(m.total, from + (props.rows?.length ?? per) - 1), total: m.total }
})
// Page buttons: first, last, and two around the current page, with gaps.
const pages = computed<(number | null)[]>(() => {
  const m = props.meta
  if (!m || m.last_page <= 1) return []
  const keep = new Set([1, m.last_page, m.current_page - 1, m.current_page, m.current_page + 1].filter((p) => p >= 1 && p <= m.last_page))
  const out: (number | null)[] = []
  let prev = 0
  for (const p of [...keep].sort((a, b) => a - b)) {
    if (p - prev > 1) out.push(null)
    out.push(p)
    prev = p
  }
  return out
})
</script>

<template>
  <section class="dt-card">
    <div v-if="$slots.toolbar" class="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
      <slot name="toolbar" />
    </div>

    <div class="relative">
      <div v-if="loading && rows?.length" class="dt-progress" aria-hidden="true" />
      <ScrollArea axis="x">
        <table class="dt" :aria-busy="loading">
          <caption v-if="caption" class="sr-only">{{ caption }}</caption>
          <thead>
            <tr>
              <th
                v-for="c in columns"
                :key="c.key"
                scope="col"
                :class="cellClass(c)"
                :style="c.width ? { width: c.width } : undefined"
                :aria-sort="ariaSort(c)"
              >
                <button
                  v-if="c.sortable"
                  type="button"
                  class="dt-sort"
                  :class="[{ 'text-slate-900': sort?.key === c.key }, c.align === 'end' ? 'flex-row-reverse' : '']"
                  @click="toggleSort(c)"
                >
                  <span>{{ c.label }}</span>
                  <ArrowUp v-if="sort?.key === c.key && sort.dir === 'asc'" class="size-3.5" aria-hidden="true" />
                  <ArrowDown v-else-if="sort?.key === c.key" class="size-3.5" aria-hidden="true" />
                  <ChevronsUpDown v-else class="size-3.5 opacity-40" aria-hidden="true" />
                </button>
                <template v-else>{{ c.label }}</template>
              </th>
            </tr>
          </thead>
          <tbody :class="{ 'opacity-60 transition-opacity': loading && rows?.length }">
            <template v-if="showSkeleton">
              <tr v-for="i in 6" :key="`s${i}`" class="dt-static">
                <td v-for="c in columns" :key="c.key" :class="cellClass(c)">
                  <span class="inline-block h-3 animate-pulse rounded-full bg-slate-100" :class="c.align === 'end' ? 'w-14' : i % 2 ? 'w-3/4' : 'w-1/2'" />
                </td>
              </tr>
            </template>
            <template v-for="row in rows ?? []" v-else :key="rowKey(row)">
              <tr :class="rowTo ? 'cursor-pointer' : 'dt-static'" @click="open(row, $event)">
                <td v-for="c in columns" :key="c.key" :class="cellClass(c)">
                  <slot :name="`cell-${c.key}`" :row="row">{{ (row as Record<string, unknown>)[c.key] ?? '—' }}</slot>
                </td>
              </tr>
              <slot name="row-after" :row="row" :colspan="columns.length" />
            </template>
            <tr v-if="isEmpty" class="dt-static">
              <td :colspan="columns.length" class="!p-0">
                <slot name="empty">
                  <EmptyState :icon="emptyIcon" :title="emptyTitle ?? '—'" :description="emptyText" />
                </slot>
              </td>
            </tr>
          </tbody>
        </table>
      </ScrollArea>
    </div>

    <footer v-if="range" class="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
      <span class="tabular-nums">{{ $t('table.showing', { from: n(range.from), to: n(range.to), total: n(range.total) }) }}</span>
      <nav v-if="pages.length" class="ms-auto flex items-center gap-1" :aria-label="$t('table.pages')">
        <button type="button" class="dt-page" :disabled="meta!.current_page <= 1" :aria-label="$t('common.previous')" @click="emit('page', meta!.current_page - 1)">
          <ChevronLeft class="size-4 rtl:rotate-180" aria-hidden="true" />
        </button>
        <template v-for="(p, i) in pages" :key="p ?? `gap${i}`">
          <span v-if="p === null" class="px-1">…</span>
          <button
            v-else
            type="button"
            class="dt-page tabular-nums"
            :class="{ 'dt-page-current': p === meta!.current_page }"
            :aria-current="p === meta!.current_page ? 'page' : undefined"
            @click="p !== meta!.current_page && emit('page', p)"
          >{{ p }}</button>
        </template>
        <button type="button" class="dt-page" :disabled="meta!.current_page >= meta!.last_page" :aria-label="$t('common.next')" @click="emit('page', meta!.current_page + 1)">
          <ChevronRight class="size-4 rtl:rotate-180" aria-hidden="true" />
        </button>
      </nav>
    </footer>
  </section>
</template>
