<script setup lang="ts">
import type { AppNotification, Pagination } from '~/types/api'

definePageMeta({ layout: 'portal', middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('notifications.title'), robots: 'noindex' })

const api = useApi()
const openNotification = useNotificationLink()
const route = useRoute()
const router = useRouter()

const unreadOnly = computed(() => route.query.unread === '1')
const page = computed(() => Number(route.query.page ?? 1) || 1)

const { data, refresh, status } = await useAsyncData(
  'notifications-page',
  async () => {
    const res = await api<AppNotification[]>('/notifications', {
      company: false,
      query: { page: page.value, per_page: 20, ...(unreadOnly.value ? { unread: 1 } : {}) },
    })
    return { items: res.data, unread: Number(res.meta.unread ?? 0), pagination: res.meta.pagination as Pagination }
  },
  { watch: [unreadOnly, page] },
)

function setQuery(q: Record<string, string | undefined>) {
  router.replace({ query: { ...route.query, ...q } })
}

async function readAll() {
  await api('/notifications/read-all', { method: 'POST', company: false })
  await refresh()
}

function open(n: AppNotification) {
  openNotification(n, () => data.value && (data.value.unread = Math.max(0, data.value.unread - 1)))
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold">{{ $t('notifications.title') }}</h1>
        <p class="text-sm text-slate-500">{{ $t('notifications.unreadCount', { n: data?.unread ?? 0 }, data?.unread ?? 0) }}</p>
      </div>
      <div class="flex items-center gap-2">
        <NuxtLink to="/settings/notifications" class="btn-ghost">{{ $t('notifications.settings') }}</NuxtLink>
        <button v-if="data?.unread" type="button" class="btn-primary" @click="readAll">{{ $t('notifications.readAll') }}</button>
      </div>
    </div>

    <div class="flex gap-1 rounded-lg bg-slate-100 p-1 text-sm" role="tablist">
      <button
        type="button"
        role="tab"
        class="flex-1 rounded-md px-3 py-1.5"
        :class="!unreadOnly ? 'bg-surface font-medium shadow-sm' : 'text-slate-600'"
        :aria-selected="!unreadOnly"
        @click="setQuery({ unread: undefined, page: undefined })"
      >
        {{ $t('notifications.all') }}
      </button>
      <button
        type="button"
        role="tab"
        class="flex-1 rounded-md px-3 py-1.5"
        :class="unreadOnly ? 'bg-surface font-medium shadow-sm' : 'text-slate-600'"
        :aria-selected="unreadOnly"
        @click="setQuery({ unread: '1', page: undefined })"
      >
        {{ $t('notifications.unread') }}
      </button>
    </div>

    <div class="card p-0">
      <p v-if="status === 'pending' && !data" class="px-4 py-8 text-center text-sm text-slate-500">{{ $t('common.loading') }}</p>
      <p v-else-if="!data?.items.length" class="px-4 py-8 text-center text-sm text-slate-500">
        {{ unreadOnly ? $t('notifications.noneUnread') : $t('notifications.empty') }}
      </p>
      <ul v-else class="divide-y divide-slate-100">
        <li v-for="n in data.items" :key="n.id">
          <button type="button" class="flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-slate-50" @click="open(n)">
            <span class="mt-1.5 size-2 shrink-0 rounded-full" :class="n.read_at ? 'bg-transparent' : 'bg-brand-600'" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <span class="block text-sm" :class="n.read_at ? 'text-slate-700' : 'font-medium text-slate-900'">{{ n.title }}</span>
              <span v-if="n.body" class="block text-sm text-slate-500">{{ n.body }}</span>
            </span>
            <span class="shrink-0 text-xs text-slate-400">{{ relativeTime(n.created_at, locale) }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div v-if="data && data.pagination.last_page > 1" class="flex items-center justify-between text-sm">
      <button type="button" class="btn-ghost" :disabled="page <= 1" @click="setQuery({ page: String(page - 1) })">{{ $t('common.previous') }}</button>
      <span class="text-slate-500">{{ $t('common.pageOf', { page, last: data.pagination.last_page }) }}</span>
      <button type="button" class="btn-ghost" :disabled="page >= data.pagination.last_page" @click="setQuery({ page: String(page + 1) })">{{ $t('common.next') }}</button>
    </div>
  </div>
</template>
