<script setup lang="ts">
import { ArrowLeft, BadgeCheck, ExternalLink, ShieldCheck } from 'lucide-vue-next'
import type { ConversationDetail, ConversationMessage } from '~/types/api'

/** One thread: messages oldest first, composer at the bottom. Checks for new messages while open. */
const props = defineProps<{ id: string; side: 'buyer' | 'supplier' }>()
const { t, locale } = useI18n()
const api = useApi()
const path = computed(() => `${props.side === 'buyer' ? '/conversations' : '/supplier/conversations'}/${props.id}`)
const list = computed(() => (props.side === 'buyer' ? '/garage/messages' : '/supplier/messages'))

const { data: c, refresh, error } = await useAsyncData(`conversation-${props.id}`, async () => (await api<ConversationDetail>(path.value)).data)
if (error.value) throw createError({ statusCode: 404, fatal: true })
useSeoMeta({ title: () => c.value?.counterparty.name ?? t('messages.title'), robots: 'noindex' })

const busy = ref(false)
const failure = ref('')
const composer = ref<{ reset: () => void }>()
const scroller = ref<HTMLElement>()

async function send(body: string, photos: File[]) {
  busy.value = true
  failure.value = ''
  try {
    const form = new FormData()
    if (body) form.append('body', body)
    photos.forEach((p) => form.append('photos[]', p))
    c.value = (await api<ConversationDetail>(`${path.value}/messages`, { method: 'POST', body: form })).data
    composer.value?.reset()
  } catch (e) {
    const err = toApiError(e)
    failure.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = false
  }
}

// New messages from the other side: check every 15 seconds while the tab is visible.
let timer: ReturnType<typeof setInterval> | undefined
const auth = useAuthStore()
// Opening the thread marked it read: update the sidebar's unread count.
const refreshUnread = () => refreshNuxtData(`msg-unread-${auth.company?.id}`)
onMounted(() => {
  refreshUnread()
  scrollDown()
  timer = setInterval(() => document.visibilityState === 'visible' && !busy.value && refresh(), 15_000)
})
onBeforeUnmount(() => clearInterval(timer))
watch(() => c.value?.messages.length, (n, old) => {
  nextTick(scrollDown)
  if (old !== undefined && n !== old) refreshUnread()
})
function scrollDown() {
  scroller.value?.scrollTo({ top: scroller.value.scrollHeight })
}

// Group messages by day, with a heading per day.
const days = computed(() => {
  const out: { key: string; label: string; items: ConversationMessage[] }[] = []
  for (const m of c.value?.messages ?? []) {
    const d = m.created_at ? new Date(m.created_at) : new Date()
    const key = d.toDateString()
    if (out.at(-1)?.key !== key) out.push({ key, label: dayLabel(d), items: [] })
    out.at(-1)!.items.push(m)
  }
  return out
})
function dayLabel(d: Date) {
  const diff = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000)
  if (diff === 0) return t('messages.today')
  if (diff === 1) return t('messages.yesterday')
  return d.toLocaleDateString(locale.value === 'ar' ? 'ar-AE' : 'en-AE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale.value === 'ar' ? 'ar-AE' : 'en-AE', { hour: 'numeric', minute: '2-digit' }) : '')
const initials = (name: string | null) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
</script>

<template>
  <div v-if="c" class="mx-auto flex h-[calc(100dvh-9rem)] max-w-4xl flex-col">
    <!-- Who and what about -->
    <header class="glass-panel flex flex-wrap items-center gap-3 rounded-t-2xl border-b border-slate-200/70 px-4 py-3 sm:px-5">
      <NuxtLink :to="list" class="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900" :aria-label="$t('messages.back')">
        <ArrowLeft class="size-5 rtl:-scale-x-100" />
      </NuxtLink>
      <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-950 text-sm font-bold text-accent-ink">{{ initials(c.counterparty.name) }}</span>
      <div class="min-w-0 flex-1">
        <p class="flex items-center gap-1.5 font-semibold text-slate-950">
          <NuxtLink v-if="c.counterparty.slug" :to="`/suppliers/${c.counterparty.slug}`" class="truncate hover:underline">{{ c.counterparty.name }}</NuxtLink>
          <span v-else class="truncate">{{ c.counterparty.name ?? $t('messages.anonymousBuyer') }}</span>
          <BadgeCheck v-if="c.counterparty.verified" class="size-4 shrink-0 text-brand-600" :aria-label="$t('home.suppliers.verified')" />
        </p>
        <p v-if="!c.counterparty.name" class="text-xs text-slate-500">{{ $t('messages.anonymousHint') }}</p>
        <p class="flex items-center gap-1.5 text-xs text-slate-500">
          <span class="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">{{ $t(`messages.about.${c.subject.type}`) }}</span>
          <span class="truncate" dir="auto">{{ c.subject.label }}</span>
        </p>
      </div>
      <NuxtLink v-if="c.subject.link" :to="c.subject.link" class="btn-ghost text-sm">
        {{ $t('messages.open') }} <ExternalLink class="size-3.5" />
      </NuxtLink>
    </header>

    <!-- Messages -->
    <div ref="scroller" class="glass-panel min-h-0 flex-1 overflow-y-auto rounded-none border-y-0 px-4 py-5 sm:px-6" aria-live="polite">
      <p class="mx-auto mb-5 flex max-w-xl items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <ShieldCheck class="mt-0.5 size-4 shrink-0 text-brand-600" />
        <span>{{ $t('messages.safety') }} {{ $t('messages.record') }}</span>
      </p>
      <section v-for="d in days" :key="d.key" class="space-y-2">
        <h2 class="sticky top-0 z-10 mx-auto my-3 w-fit rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-medium text-slate-500">{{ d.label }}</h2>
        <div v-for="m in d.items" :key="m.id" class="flex" :class="m.mine ? 'justify-end' : 'justify-start'">
          <div
            class="max-w-[85%] rounded-2xl px-3.5 py-2 text-sm shadow-sm sm:max-w-[70%]"
            :class="m.mine ? 'rounded-ee-md bg-accent text-accent-ink' : 'rounded-es-md border border-slate-200 bg-slate-50 text-slate-900'"
          >
            <p v-if="m.mine && m.author" class="mb-0.5 text-[11px] font-medium opacity-80">{{ m.author }}</p>
            <div v-if="m.photos.length" class="mb-1.5 grid gap-1.5" :class="m.photos.length > 1 ? 'grid-cols-2' : ''">
              <a v-for="(p, i) in m.photos" :key="p.id" :href="p.url" target="_blank" rel="noopener" class="block overflow-hidden rounded-xl">
                <img :src="p.thumb_url" :alt="$t('messages.photo', { n: i + 1 })" class="max-h-56 w-full object-cover" loading="lazy">
              </a>
            </div>
            <p v-if="m.body" class="whitespace-pre-line break-words" dir="auto">{{ m.body }}</p>
            <p class="mt-0.5 text-end text-[10px]" :class="m.mine ? 'opacity-70' : 'text-slate-400'">{{ time(m.created_at) }}</p>
          </div>
        </div>
      </section>
    </div>

    <!-- Reply -->
    <footer class="glass-panel rounded-b-2xl border-t border-slate-200/70 px-3 py-3 sm:px-4">
      <p v-if="failure" class="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ failure }}</p>
      <MessageComposer v-if="c.can_reply" ref="composer" :busy="busy" :max-photos="c.max_photos" autofocus @send="send" />
      <p v-else class="px-2 py-1 text-sm text-slate-500">{{ $t('messages.closed') }}</p>
    </footer>
  </div>
</template>
