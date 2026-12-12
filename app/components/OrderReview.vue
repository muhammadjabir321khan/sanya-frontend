<script setup lang="ts">
import type { Order, RatingKey, Review } from '~/types/api'
import type { ApiError } from '~/utils/api-error'

/**
 * The review on an order. Buyer: a form while the order can be reviewed, then the review.
 * Supplier: the buyer's review and a one-time reply.
 */
const props = defineProps<{ order: Order; side: 'buyer' | 'supplier' }>()
const emit = defineEmits<{ changed: [] }>()
const api = useApi()
const auth = useAuthStore()
const keys: RatingKey[] = ['accuracy', 'condition', 'communication', 'delivery', 'overall']

const review = computed<Review | null | undefined>(() => props.order.review)
const canReview = computed(() => props.side === 'buyer' && props.order.can.review && auth.can('orders.create'))
const canReply = computed(() => props.side === 'supplier' && review.value && !review.value.reply && auth.can('orders.manage'))

const ratings = reactive<Record<RatingKey, number | null>>({ accuracy: null, condition: null, communication: null, delivery: null, overall: null })
const comment = ref('')
const reply = ref('')
const busy = ref(false)
const error = ref<ApiError | null>(null)
const complete = computed(() => keys.every((k) => ratings[k]))

async function submit() {
  busy.value = true
  error.value = null
  try {
    await api(`/orders/${props.order.id}/review`, { method: 'POST', body: { ratings, comment: comment.value || null } })
    emit('changed')
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}

async function sendReply() {
  if (!review.value) return
  busy.value = true
  error.value = null
  try {
    await api(`/supplier/reviews/${review.value.id}/reply`, { method: 'POST', body: { reply: reply.value } })
    emit('changed')
  } catch (e) {
    error.value = e as ApiError
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="review || canReview" class="card space-y-3 text-sm">
    <h2 class="font-semibold">{{ side === 'buyer' && !review ? $t('review.rateOrder') : $t('review.title') }}</h2>

    <form v-if="!review && canReview" class="space-y-3" @submit.prevent="submit">
      <p class="text-slate-600">{{ $t('review.intro') }}</p>
      <div v-for="k in keys" :key="k" class="flex items-center justify-between gap-3">
        <span :class="k === 'overall' ? 'font-medium' : 'text-slate-700'">{{ $t(`review.k.${k}`) }}</span>
        <StarRating v-model="ratings[k]" editable size="md" :label="$t(`review.k.${k}`)" />
      </div>
      <div>
        <label class="label" :for="`rc-${order.id}`">{{ $t('review.comment') }} <span class="text-slate-400">({{ $t('common.optional') }})</span></label>
        <textarea :id="`rc-${order.id}`" v-model="comment" rows="3" maxlength="1000" class="input" :placeholder="$t('review.commentHint')" />
      </div>
      <p v-if="error" class="field-error">{{ error.first('review') ?? error.message }}</p>
      <button class="btn-primary w-full" :disabled="busy || !complete">{{ $t('review.submit') }}</button>
    </form>

    <template v-else-if="review">
      <div class="space-y-1">
        <div v-for="k in keys" :key="k" class="flex items-center justify-between">
          <span :class="k === 'overall' ? 'font-medium' : 'text-slate-600'">{{ $t(`review.k.${k}`) }}</span>
          <StarRating :value="review.ratings[k]" />
        </div>
      </div>
      <p v-if="review.comment" class="whitespace-pre-line rounded bg-slate-50 p-2">{{ review.comment }}</p>
      <p v-if="review.hidden" class="text-xs text-slate-500">{{ $t('review.hidden') }}</p>
      <div v-if="review.reply" class="rounded border-s-4 border-brand-500 bg-brand-50 p-2">
        <p class="text-xs font-medium text-brand-900">{{ $t('review.supplierReply') }}</p>
        <p class="whitespace-pre-line">{{ review.reply }}</p>
      </div>
      <form v-else-if="canReply" class="space-y-2" @submit.prevent="sendReply">
        <label class="label" :for="`rr-${order.id}`">{{ $t('review.reply') }}</label>
        <textarea :id="`rr-${order.id}`" v-model="reply" rows="2" maxlength="1000" class="input" />
        <p class="text-xs text-slate-500">{{ $t('review.replyHelp') }}</p>
        <p v-if="error" class="field-error">{{ error.first('reply') ?? error.message }}</p>
        <button class="btn-primary" :disabled="busy || reply.trim().length < 2">{{ $t('review.postReply') }}</button>
      </form>
    </template>
  </section>
</template>
