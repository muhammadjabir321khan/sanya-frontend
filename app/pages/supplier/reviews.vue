<script setup lang="ts">
import type { Review, ReviewSummary } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

definePageMeta({ layout: 'portal', middleware: 'auth', requires: 'can_sell' })
const { t, locale } = useI18n()
const api = useApi()
const auth = useAuthStore()
useSeoMeta({ title: () => t('review.supplierTitle'), robots: 'noindex' })

const rating = ref<number | ''>('')
const unanswered = ref(false)
const page = ref(1)
const { data, pending } = await useAsyncData(
  'supplier-reviews',
  async () => {
    const res = await api<Review[]>('/supplier/reviews', { query: { rating: rating.value || undefined, unanswered: unanswered.value ? 1 : undefined, page: page.value } })
    return { items: res.data, meta: res.meta as { last_page: number; summary: ReviewSummary } }
  },
  { watch: [rating, unanswered, page] },
)
watch([rating, unanswered], () => (page.value = 1))

const drafts = reactive<Record<string, string>>({})
const busy = ref<string | null>(null)
const errors = reactive<Record<string, string>>({})
async function reply(r: Review) {
  busy.value = r.id
  delete errors[r.id]
  try {
    const res = await api<Review>(`/supplier/reviews/${r.id}/reply`, { method: 'POST', body: { reply: drafts[r.id] } })
    Object.assign(r, res.data)
  } catch (e) {
    errors[r.id] = (e as ApiError).first('reply') ?? (e as ApiError).message
  } finally {
    busy.value = null
  }
}
const buyerName = (r: Review) => (typeof r.buyer === 'string' ? r.buyer : '')
</script>

<template>
  <div class="space-y-5">
    <header>
      <h1 class="text-2xl font-semibold">{{ $t('review.supplierTitle') }}</h1>
      <p class="text-sm text-slate-600">{{ $t('review.supplierIntro') }}</p>
    </header>

    <section v-if="data" class="card"><RatingSummary :summary="data.meta.summary" /></section>

    <div class="flex flex-wrap items-center gap-3 text-sm">
      <label class="flex items-center gap-2">
        {{ $t('review.filterRating') }}
        <select v-model="rating" class="input w-32">
          <option value="">{{ $t('cases.filter.all') }}</option>
          <option v-for="n in [5, 4, 3, 2, 1]" :key="n" :value="n">{{ n }}★</option>
        </select>
      </label>
      <label class="flex items-center gap-2"><input v-model="unanswered" type="checkbox" class="accent-brand-600"> {{ $t('review.unanswered') }}</label>
    </div>

    <p v-if="!pending && !data?.items.length" class="card text-center text-sm text-slate-500">{{ $t('review.none') }}</p>

    <article v-for="r in data?.items ?? []" :key="r.id" class="card space-y-2 text-sm">
      <div class="flex flex-wrap items-center gap-2">
        <StarRating :value="r.ratings.overall" />
        <span class="font-medium">{{ buyerName(r) }}</span>
        <NuxtLink v-if="r.order" :to="`/supplier/orders/${r.order.id}`" class="font-mono text-xs text-brand-600 hover:underline" dir="ltr">{{ r.order.number }}</NuxtLink>
        <span class="text-xs text-slate-500">{{ formatDate(r.created_at, locale) }}</span>
        <span v-if="r.hidden" class="rounded-full bg-slate-200 px-2 py-0.5 text-xs">{{ $t('review.hiddenShort') }}</span>
      </div>
      <p class="flex flex-wrap gap-x-4 text-xs text-slate-500">
        <span v-for="k in (['accuracy', 'condition', 'communication', 'delivery'] as const)" :key="k">{{ $t(`review.k.${k}`) }}: {{ r.ratings[k] }}/5</span>
      </p>
      <p v-if="r.comment" class="whitespace-pre-line">{{ r.comment }}</p>
      <div v-if="r.reply" class="rounded border-s-4 border-brand-500 bg-brand-50 p-2">
        <p class="text-xs font-medium text-brand-900">{{ $t('review.yourReply') }}</p>
        <p class="whitespace-pre-line">{{ r.reply }}</p>
      </div>
      <form v-else-if="auth.can('orders.manage')" class="flex flex-wrap gap-2" @submit.prevent="reply(r)">
        <label class="sr-only" :for="`reply-${r.id}`">{{ $t('review.reply') }}</label>
        <textarea :id="`reply-${r.id}`" v-model="drafts[r.id]" rows="1" maxlength="1000" class="input flex-1" :placeholder="$t('review.replyHelp')" />
        <button class="btn-primary" :disabled="busy === r.id || (drafts[r.id] ?? '').trim().length < 2">{{ $t('review.postReply') }}</button>
        <p v-if="errors[r.id]" class="field-error w-full">{{ errors[r.id] }}</p>
      </form>
    </article>

    <div v-if="data && data.meta.last_page > 1" class="flex justify-center gap-2">
      <button type="button" class="btn-ghost" :disabled="page <= 1" @click="page--">{{ $t('common.previous') }}</button>
      <span class="self-center text-sm text-slate-600">{{ page }} / {{ data.meta.last_page }}</span>
      <button type="button" class="btn-ghost" :disabled="page >= data.meta.last_page" @click="page++">{{ $t('common.next') }}</button>
    </div>
  </div>
</template>
