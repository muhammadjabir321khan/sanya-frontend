<script setup lang="ts">
import type { AppNotification } from '~/types/api'

/** In-app notifications. Polls every minute while the tab is visible. */
const api = useApi()
const auth = useAuthStore()
const { locale } = useI18n()
const openNotification = useNotificationLink()

const items = ref<AppNotification[]>([])
const unread = ref(0)
const open = ref(false)
const root = ref<HTMLElement | null>(null)

async function load() {
  if (!auth.isLoggedIn || auth.limited) return
  try {
    const res = await api<AppNotification[]>('/notifications', { company: false, query: { per_page: 10 } })
    items.value = res.data
    unread.value = Number(res.meta.unread ?? 0)
  } catch {
    // The bell is best effort; the pages still work.
  }
}

async function follow(n: AppNotification) {
  open.value = false
  await openNotification(n, () => (unread.value = Math.max(0, unread.value - 1)))
}

async function readAll() {
  await api('/notifications/read-all', { method: 'POST', company: false })
  items.value = items.value.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
  unread.value = 0
}

let timer: ReturnType<typeof setInterval> | undefined
function onDocClick(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
onMounted(() => {
  load()
  timer = setInterval(() => document.visibilityState === 'visible' && load(), 60_000)
  document.addEventListener('click', onDocClick)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('click', onDocClick)
})
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      class="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
      :aria-label="$t('notifications.title')"
      :aria-expanded="open"
      @click="open = !open; open && load()"
    >
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      <span v-if="unread" class="absolute -end-0.5 -top-0.5 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">{{ unread > 9 ? '9+' : unread }}</span>
    </button>
    <div v-if="open" class="absolute end-0 z-30 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-popover shadow-2xl backdrop-blur-xl">
      <div class="flex items-center justify-between border-b border-slate-100 px-4 py-2">
        <p class="text-sm font-semibold">{{ $t('notifications.title') }}</p>
        <button v-if="unread" type="button" class="text-xs text-brand-700 hover:underline" @click="readAll">{{ $t('notifications.readAll') }}</button>
      </div>
      <p v-if="!items.length" class="px-4 py-6 text-center text-sm text-slate-500">{{ $t('notifications.empty') }}</p>
      <ul v-else class="max-h-96 divide-y divide-slate-100 overflow-y-auto">
        <li v-for="n in items" :key="n.id">
          <button type="button" class="block w-full px-4 py-3 text-start hover:bg-slate-50" :class="{ 'bg-brand-50/50': !n.read_at }" @click="follow(n)">
            <p class="text-sm" :class="n.read_at ? 'text-slate-700' : 'font-medium text-slate-900'">{{ n.title }}</p>
            <p v-if="n.body" class="truncate text-xs text-slate-500">{{ n.body }}</p>
            <p class="mt-0.5 text-[11px] text-slate-400">{{ relativeTime(n.created_at, locale) }}</p>
          </button>
        </li>
      </ul>
      <NuxtLink to="/notifications" class="block border-t border-slate-100 px-4 py-2 text-center text-xs font-medium text-brand-700 hover:bg-slate-50" @click="open = false">
        {{ $t('notifications.seeAll') }}
      </NuxtLink>
    </div>
  </div>
</template>
