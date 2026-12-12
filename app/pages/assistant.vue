<script setup lang="ts">
import { Bot, Check, FileText, Loader2, MessageSquarePlus, Send, ShoppingCart, Trash2 } from 'lucide-vue-next'
import type { AssistantCard, AssistantChatSummary, AssistantMessage } from '~/types/api'

/*
 * The purchasing assistant (roadmap B8). Ask in plain words; it searches the marketplace, compares
 * offers and proposes a cart or a request for quotes. A proposal does nothing until you press its
 * button, and even then it only fills your cart or saves a draft: you check out and send yourself.
 */
definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_buy' })
const { t, locale } = useI18n()
useSeoMeta({ title: () => t('assistant.title'), robots: 'noindex' })
const api = useApi()
const auth = useAuthStore()
const cart = useCartStore()
const route = useRoute()
const router = useRouter()

type Usage = { enabled: boolean; used_today: number; limit: number }
const { data: chats, refresh: refreshChats } = await useAsyncData(`assistant-chats-${auth.company?.id}`, async () => {
  const res = await api<AssistantChatSummary[]>('/assistant/chats')
  return { list: res.data, usage: res.meta as unknown as Usage }
})
const left = computed(() => Math.max(0, (chats.value?.usage.limit ?? 0) - (chats.value?.usage.used_today ?? 0)))

const text = ref('')
const asking = ref(false)
const error = ref('')
const stream = ref<HTMLElement | null>(null)

const chatId = computed(() => (typeof route.query.chat === 'string' ? route.query.chat : null))
const messages = ref<AssistantMessage[]>([])
const loadingChat = ref(false)
async function loadChat(id: string | null) {
  messages.value = []
  if (!id) return
  loadingChat.value = true
  try {
    messages.value = (await api<{ messages: AssistantMessage[] }>(`/assistant/chats/${id}`)).data.messages
    scrollDown()
  } catch {
    router.replace({ query: {} })
  } finally {
    loadingChat.value = false
  }
}

watch(chatId, (id) => {
  if (!asking.value) loadChat(id) // a new chat's first answer is already on screen
})
onMounted(() => loadChat(chatId.value))

function scrollDown() {
  nextTick(() => stream.value?.lastElementChild?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
}

// ── Asking ───────────────────────────────────────────────────────────────
async function ask(question = text.value) {
  const q = question.trim()
  if (q.length < 2 || asking.value) return
  asking.value = true
  error.value = ''
  const pending: AssistantMessage = { id: -1, role: 'user', text: q, failed: false, cards: [], created_at: new Date().toISOString() }
  messages.value.push(pending)
  text.value = ''
  scrollDown()
  try {
    const res = await api<{ chat: { id: string }; messages: AssistantMessage[] }>('/assistant/ask', { method: 'POST', body: { text: q, chat_id: chatId.value ?? undefined } })
    messages.value.splice(messages.value.indexOf(pending), 1, ...res.data.messages)
    if (res.data.chat.id !== chatId.value) await router.replace({ query: { chat: res.data.chat.id } })
    refreshChats()
    scrollDown()
  } catch (e) {
    messages.value.splice(messages.value.indexOf(pending), 1)
    text.value = q
    const err = toApiError(e)
    error.value = Object.values(err.errors).flat()[0] ?? err.message
  } finally {
    asking.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    ask()
  }
}
const suggestions = computed(() => [t('assistant.try1'), t('assistant.try2'), t('assistant.try3')])

function newChat() {
  router.replace({ query: {} })
  error.value = ''
}
async function removeChat(id: string) {
  if (!confirm(t('assistant.deleteConfirm'))) return
  await api(`/assistant/chats/${id}`, { method: 'DELETE' }).catch(() => null)
  if (id === chatId.value) newChat()
  refreshChats()
}

// ── Proposals ────────────────────────────────────────────────────────────
const accepting = ref<string | null>(null)
const cardError = ref<Record<string, string>>({})
async function accept(message: AssistantMessage, card: AssistantCard) {
  const key = `${message.id}-${card.index}`
  accepting.value = key
  delete cardError.value[key]
  try {
    const res = await api<AssistantCard>(`/assistant/chats/${chatId.value}/messages/${message.id}/cards/${card.index}/accept`, { method: 'POST' })
    message.cards.splice(message.cards.indexOf(card), 1, res.data)
    if (res.data.type === 'cart') cart.refresh()
  } catch (e) {
    const err = toApiError(e)
    cardError.value[key] = Object.values(err.errors).flat()[0] ?? err.message
  } finally {
    accepting.value = null
  }
}
const canAccept = (card: AssistantCard) => (card.type === 'cart' ? auth.can('orders.create') : auth.can('rfqs.create'))
const conditionLabel = (c: string) => t(`condition.${c}`)
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-[16rem_1fr]">
    <!-- Earlier chats -->
    <aside class="order-2 space-y-2 lg:order-1" :aria-label="$t('assistant.history')">
      <button type="button" class="btn-secondary w-full justify-center" @click="newChat"><MessageSquarePlus class="size-4" aria-hidden="true" />{{ $t('assistant.newChat') }}</button>
      <ul class="space-y-1">
        <li v-for="c in chats?.list ?? []" :key="c.id" class="group flex items-center gap-1">
          <NuxtLink :to="{ query: { chat: c.id } }" class="flex-1 truncate rounded-lg px-3 py-2 text-sm hover:bg-slate-100" :class="c.id === chatId ? 'bg-slate-100 font-medium' : 'text-slate-600'">{{ c.title }}</NuxtLink>
          <button type="button" class="btn-ghost px-2 py-1 opacity-60 group-hover:opacity-100" :aria-label="$t('assistant.deleteChat', { title: c.title })" @click="removeChat(c.id)"><Trash2 class="size-4" aria-hidden="true" /></button>
        </li>
      </ul>
    </aside>

    <section class="order-1 flex min-h-[70vh] flex-col lg:order-2">
      <PageHeader :title="$t('assistant.title')" :description="$t('assistant.intro')" />

      <div v-if="chats && !chats.usage.enabled" class="card text-sm">
        <h2 class="font-semibold">{{ $t('assistant.offTitle') }}</h2>
        <p class="mt-1 text-slate-600">{{ $t('assistant.offText') }}</p>
        <NuxtLink to="/products" class="btn-secondary mt-3">{{ $t('assistant.searchInstead') }}</NuxtLink>
      </div>

      <template v-else>
        <div ref="stream" class="flex-1 space-y-4 py-4" aria-live="polite">
          <div v-if="loadingChat" class="flex justify-center py-10"><Loader2 class="size-6 animate-spin text-slate-400" aria-hidden="true" /></div>
          <div v-else-if="!messages.length" class="card text-center">
            <Bot class="mx-auto size-8 text-brand-500" aria-hidden="true" />
            <p class="mt-2 text-sm text-slate-600">{{ $t('assistant.empty') }}</p>
            <div class="mt-4 flex flex-wrap justify-center gap-2">
              <button v-for="s in suggestions" :key="s" type="button" class="rounded-full border border-slate-200 px-3 py-1.5 text-sm hover:border-brand-400 hover:bg-brand-50/50" @click="ask(s)">{{ s }}</button>
            </div>
          </div>

          <article v-for="m in messages" :key="m.id" :data-role="m.role" class="space-y-3">
            <div v-if="m.role === 'user'" class="ms-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-ee-sm bg-brand-600 px-4 py-2.5 text-sm text-white">{{ m.text }}</div>
            <template v-else>
              <div class="flex gap-3">
                <span class="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"><Bot class="size-4" aria-hidden="true" /></span>
                <p class="max-w-[85%] whitespace-pre-line rounded-2xl rounded-es-sm px-4 py-2.5 text-sm" :class="m.failed ? 'bg-danger-soft text-danger' : 'bg-slate-100 text-slate-800'">{{ m.text }}</p>
              </div>

              <div v-for="card in m.cards" :key="card.index" class="ms-11">
                <!-- Offers found -->
                <div v-if="card.type === 'listings'" class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" :aria-label="$t('assistant.offersFor', { q: card.title })" role="group">
                  <NuxtLink v-for="o in card.offers" :key="o.id" :to="`/products/${o.id}`" class="card flex gap-3 p-3 text-sm hover:border-brand-300" :class="{ 'opacity-60': !o.available }">
                    <img v-if="o.thumb_url" :src="o.thumb_url" alt="" class="size-14 shrink-0 rounded-lg object-cover">
                    <span class="min-w-0 flex-1">
                      <span class="line-clamp-2 font-medium">{{ o.title }}</span>
                      <span class="block text-xs text-slate-500">{{ conditionLabel(o.condition) }}<template v-if="o.brand"> · {{ o.brand }}</template></span>
                      <span class="block text-xs text-slate-500">{{ o.supplier.name }}<template v-if="o.supplier.rating"> · ★ {{ o.supplier.rating.toFixed(1) }}</template></span>
                      <span class="mt-1 block font-semibold">{{ o.available ? formatMoney(o.price, locale) : $t('assistant.noLongerAvailable') }}</span>
                    </span>
                  </NuxtLink>
                </div>

                <!-- Proposed cart -->
                <div v-else-if="card.type === 'cart'" class="card max-w-xl space-y-3 p-4" role="group" :aria-label="$t('assistant.proposedCart')">
                  <h3 class="flex items-center gap-2 font-semibold"><ShoppingCart class="size-4" aria-hidden="true" />{{ $t('assistant.proposedCart') }}</h3>
                  <ul class="divide-y divide-slate-100 text-sm">
                    <li v-for="l in card.lines" :key="l.offer.id" class="flex justify-between gap-3 py-2">
                      <span><span class="font-medium">{{ l.quantity }} × {{ l.offer.title }}</span><span class="block text-xs text-slate-500">{{ l.offer.supplier.name }}</span></span>
                      <span class="whitespace-nowrap">{{ formatMoney(Number(l.offer.price) * l.quantity, locale) }}</span>
                    </li>
                  </ul>
                  <p class="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold"><span>{{ $t('assistant.total') }}</span><span>{{ formatMoney(card.total, locale) }}</span></p>
                  <template v-if="card.status === 'accepted'">
                    <p class="flex items-center gap-2 text-sm text-success"><Check class="size-4" aria-hidden="true" />{{ $t('assistant.addedToCart') }}</p>
                    <p v-for="s in card.result?.skipped ?? []" :key="s.title" class="text-xs text-warning">{{ $t(`assistant.skipped.${s.reason}`, { title: s.title }) }}</p>
                    <NuxtLink to="/cart" class="btn-secondary">{{ $t('assistant.openCart') }}</NuxtLink>
                  </template>
                  <template v-else-if="canAccept(card)">
                    <button type="button" class="btn-primary" :disabled="accepting !== null" @click="accept(m, card)">
                      <Loader2 v-if="accepting === `${m.id}-${card.index}`" class="size-4 animate-spin" aria-hidden="true" />{{ $t('assistant.addToCart') }}
                    </button>
                    <p class="text-xs text-slate-500">{{ $t('assistant.cartHint') }}</p>
                  </template>
                  <p v-else class="text-xs text-slate-500">{{ $t('assistant.noCartPermission') }}</p>
                  <p v-if="cardError[`${m.id}-${card.index}`]" class="field-error" role="alert">{{ cardError[`${m.id}-${card.index}`] }}</p>
                </div>

                <!-- Proposed request for quotes -->
                <div v-else-if="card.type === 'rfq'" class="card max-w-xl space-y-3 p-4" role="group" :aria-label="$t('assistant.proposedRequest')">
                  <h3 class="flex items-center gap-2 font-semibold"><FileText class="size-4" aria-hidden="true" />{{ $t('assistant.proposedRequest') }}</h3>
                  <p v-if="card.vehicle" class="text-sm text-slate-600">{{ $t('assistant.forVehicle', { vehicle: card.vehicle }) }}</p>
                  <ul class="list-inside list-disc text-sm">
                    <li v-for="(i, n) in card.items" :key="n">{{ i.quantity }} × {{ i.name }}<template v-if="i.oem_number"> ({{ i.oem_number }})</template></li>
                  </ul>
                  <p v-if="card.notes" class="text-sm text-slate-600">{{ card.notes }}</p>
                  <template v-if="card.status === 'accepted' && card.result">
                    <p class="flex items-center gap-2 text-sm text-success"><Check class="size-4" aria-hidden="true" />{{ $t('assistant.draftSaved') }}</p>
                    <NuxtLink :to="`/garage/rfqs/${card.result.rfq_id}`" class="btn-secondary">{{ $t('assistant.openDraft') }}</NuxtLink>
                  </template>
                  <template v-else-if="canAccept(card)">
                    <button type="button" class="btn-primary" :disabled="accepting !== null" @click="accept(m, card)">
                      <Loader2 v-if="accepting === `${m.id}-${card.index}`" class="size-4 animate-spin" aria-hidden="true" />{{ $t('assistant.createDraft') }}
                    </button>
                    <p class="text-xs text-slate-500">{{ $t('assistant.draftHint') }}</p>
                  </template>
                  <p v-else class="text-xs text-slate-500">{{ $t('assistant.noRfqPermission') }}</p>
                  <p v-if="cardError[`${m.id}-${card.index}`]" class="field-error" role="alert">{{ cardError[`${m.id}-${card.index}`] }}</p>
                </div>
              </div>
            </template>
          </article>

          <div v-if="asking" class="flex items-center gap-3 text-sm text-slate-500">
            <span class="grid size-8 place-items-center rounded-full bg-brand-50 text-brand-600"><Bot class="size-4" aria-hidden="true" /></span>
            <Loader2 class="size-4 animate-spin" aria-hidden="true" />{{ $t('assistant.thinking') }}
          </div>
        </div>

        <form class="card sticky bottom-3 space-y-2 p-3" @submit.prevent="ask()">
          <div class="flex items-end gap-2">
            <label for="assistant-input" class="sr-only">{{ $t('assistant.placeholder') }}</label>
            <textarea id="assistant-input" v-model="text" rows="2" maxlength="1000" class="input min-h-0 flex-1 resize-none" :placeholder="$t('assistant.placeholder')" :disabled="asking" @keydown="onKey" />
            <button type="submit" class="btn-primary" :disabled="asking || text.trim().length < 2 || left === 0" :aria-label="$t('assistant.send')"><Send class="size-4 rtl:-scale-x-100" aria-hidden="true" /></button>
          </div>
          <p v-if="error" class="field-error" role="alert">{{ error }}</p>
          <p class="text-xs text-slate-500">{{ $t('assistant.disclaimer') }} · {{ $t('assistant.left', { n: left, limit: chats?.usage.limit ?? 0 }) }}</p>
        </form>
      </template>
    </section>
  </div>
</template>
