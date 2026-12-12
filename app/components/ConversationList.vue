<script setup lang="ts">
import { BadgeCheck, Camera, MessagesSquare } from 'lucide-vue-next'
import type { ConversationSummary } from '~/types/api'

/** Message threads for one side, newest first, with unread counts. */
const props = defineProps<{ side: 'buyer' | 'supplier' }>()
const { t, locale } = useI18n()
const api = useApi()
const filter = ref<'all' | 'unread'>('all')
const page = ref(1)
const base = computed(() => (props.side === 'buyer' ? '/garage/messages/' : '/supplier/messages/'))

const { data, pending } = await useAsyncData(
  `conversations-${props.side}`,
  async () => {
    const res = await api<ConversationSummary[]>(props.side === 'buyer' ? '/conversations' : '/supplier/conversations', {
      query: { unread: filter.value === 'unread' ? 1 : undefined, page: page.value },
    })
    return { items: res.data, meta: res.meta as { current_page: number; last_page: number; total: number; unread: number } }
  },
  { watch: [filter, page] },
)
watch(filter, () => (page.value = 1))

const tabs = computed(() => [
  { value: 'all' as const, label: t('messages.filterAll') },
  { value: 'unread' as const, label: t('messages.filterUnread'), count: data.value?.meta.unread || null },
])

const initials = (name: string | null) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
const when = (iso: string | null) => (iso ? messageTime(iso, locale.value, t) : '')
</script>

<template>
  <div>
    <PageHeader :title="$t('messages.title')" :description="side === 'buyer' ? $t('messages.introBuyer') : $t('messages.introSupplier')">
      <template #actions>
        <SegmentedTabs v-model="filter" :tabs="tabs" :label="$t('messages.title')" />
      </template>
    </PageHeader>

    <div class="glass-panel overflow-hidden rounded-2xl">
      <div v-if="pending && !data" class="space-y-px">
        <div v-for="i in 4" :key="i" class="h-20 animate-pulse bg-slate-50" />
      </div>
      <EmptyState
        v-else-if="!data?.items.length"
        :icon="MessagesSquare"
        :title="filter === 'unread' ? $t('messages.emptyUnread') : $t('messages.empty')"
        :description="filter === 'unread' ? undefined : side === 'buyer' ? $t('messages.emptyBuyer') : $t('messages.emptySupplier')"
      />
      <ul v-else class="divide-y divide-slate-200/70">
        <li v-for="c in data.items" :key="c.id">
          <NuxtLink :to="`${base}${c.id}`" class="flex items-start gap-3 px-4 py-4 transition hover:bg-slate-50 sm:px-5">
            <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-950 text-sm font-bold text-accent-ink">{{ initials(c.counterparty.name) }}</span>
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2">
                <span class="truncate font-semibold text-slate-950" :class="c.unread ? '' : 'font-medium'">{{ c.counterparty.name ?? $t('messages.anonymousBuyer') }}</span>
                <BadgeCheck v-if="c.counterparty.verified" class="size-4 shrink-0 text-brand-600" :aria-label="$t('home.suppliers.verified')" />
                <span class="ms-auto shrink-0 text-xs text-slate-500">{{ when(c.updated_at) }}</span>
              </span>
              <span class="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <span class="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">{{ $t(`messages.about.${c.subject.type}`) }}</span>
                <span class="truncate" dir="auto">{{ c.subject.label }}</span>
              </span>
              <span class="mt-1 flex items-center gap-2 text-sm">
                <span class="line-clamp-1 flex-1" :class="c.unread ? 'font-medium text-slate-900' : 'text-slate-500'" dir="auto">
                  <template v-if="c.last_message?.mine">{{ $t('messages.you') }}: </template>
                  <template v-if="c.last_message?.body">{{ c.last_message.body }}</template>
                  <span v-else class="inline-flex items-center gap-1"><Camera class="size-3.5" />{{ $t('messages.sentPhoto') }}</span>
                </span>
                <span v-if="c.unread" class="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-accent-ink" :aria-label="$t('messages.unread', { n: c.unread })">{{ c.unread }}</span>
              </span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </div>

    <nav v-if="(data?.meta.last_page ?? 1) > 1" class="mt-4 flex items-center justify-center gap-2 text-sm">
      <button class="btn-ghost" :disabled="page <= 1" @click="page--">‹</button>
      <span class="text-slate-500">{{ page }} / {{ data?.meta.last_page }}</span>
      <button class="btn-ghost" :disabled="page >= (data?.meta.last_page ?? 1)" @click="page++">›</button>
    </nav>
  </div>
</template>
