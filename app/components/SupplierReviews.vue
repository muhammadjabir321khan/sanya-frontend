<script setup lang="ts">
import type { Review, ReviewSummary } from '~/types/api'

/** Public, anonymised reviews of a supplier: buyers appear by business type and emirate only. */
const props = defineProps<{ slug: string }>()
const { t, te, locale } = useI18n()
const api = useApi()
const items = ref<Review[]>([])
const page = ref(1)
const last = ref(1)
const loading = ref(false)

const { data: summary } = await useAsyncData(`supplier-reviews-${props.slug}`, async () => {
  const res = await api<Review[]>(`/suppliers/${props.slug}/reviews`, { company: false, query: { per_page: 5 } })
  items.value = res.data
  last.value = (res.meta.last_page as number) ?? 1
  return res.meta.summary as ReviewSummary
})

async function more() {
  loading.value = true
  try {
    const res = await api<Review[]>(`/suppliers/${props.slug}/reviews`, { company: false, query: { per_page: 5, page: page.value + 1 } })
    items.value.push(...res.data)
    page.value++
    last.value = (res.meta.last_page as number) ?? last.value
  } finally {
    loading.value = false
  }
}

function who(r: Review) {
  const b = r.buyer && typeof r.buyer === 'object' ? r.buyer : null
  const parts = [b?.business_type ? t(`businessType.${b.business_type}`) : t('review.aBuyer'), b?.emirate && te(`emirates.${b.emirate}`) ? t(`emirates.${b.emirate}`) : null]
  return parts.filter(Boolean).join(', ')
}
</script>

<template>
  <section v-if="summary" class="card space-y-4">
    <h2 class="text-lg font-semibold">{{ $t('review.title') }}</h2>
    <p v-if="!summary.count" class="text-sm text-slate-500">{{ $t('review.noneYet') }}</p>
    <template v-else>
      <RatingSummary :summary="summary" />
      <ul class="divide-y">
        <li v-for="r in items" :key="r.id" class="space-y-1 py-3 text-sm">
          <div class="flex flex-wrap items-center gap-2">
            <StarRating :value="r.ratings.overall" />
            <span class="text-slate-600">{{ who(r) }}</span>
            <span class="text-xs text-slate-400">{{ formatDate(r.created_at, locale) }}</span>
          </div>
          <p v-if="r.comment" class="whitespace-pre-line">{{ r.comment }}</p>
          <div v-if="r.reply" class="rounded border-s-4 border-brand-500 bg-brand-50 p-2">
            <p class="text-xs font-medium text-brand-900">{{ $t('review.supplierReply') }}</p>
            <p class="whitespace-pre-line">{{ r.reply }}</p>
          </div>
        </li>
      </ul>
      <button v-if="page < last" type="button" class="btn-ghost w-full" :disabled="loading" @click="more">{{ $t('review.more') }}</button>
    </template>
  </section>
</template>
