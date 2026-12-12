<script setup lang="ts">
import { ArrowLeft, ShieldCheck } from 'lucide-vue-next'
import type { ConversationAbout, ConversationDetail } from '~/types/api'

/** First message about a part, request, quotation or order: /…/messages/new?about=&id=&label=&to= */
const props = defineProps<{ side: 'buyer' | 'supplier' }>()
const { t } = useI18n()
const api = useApi()
const route = useRoute()
const about = computed(() => String(route.query.about ?? '') as ConversationAbout)
const subjectId = computed(() => String(route.query.id ?? ''))
const label = computed(() => (route.query.label ? String(route.query.label) : ''))
const to = computed(() => (route.query.to ? String(route.query.to) : ''))
const base = computed(() => (props.side === 'buyer' ? '/garage/messages' : '/supplier/messages'))
useSeoMeta({ title: () => t('messages.newTitle'), robots: 'noindex' })

const busy = ref(false)
const failure = ref('')

async function send(body: string, photos: File[]) {
  busy.value = true
  failure.value = ''
  try {
    const form = new FormData()
    form.append('about', about.value)
    form.append('id', subjectId.value)
    if (body) form.append('body', body)
    photos.forEach((p) => form.append('photos[]', p))
    const res = await api<ConversationDetail>(props.side === 'buyer' ? '/conversations' : '/supplier/conversations', { method: 'POST', body: form })
    await navigateTo(`${base.value}/${res.data.id}`, { replace: true })
  } catch (e) {
    const err = toApiError(e)
    failure.value = Object.values(err.errors ?? {})[0]?.[0] ?? err.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink :to="base" class="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
      <ArrowLeft class="size-4 rtl:-scale-x-100" /> {{ $t('messages.back') }}
    </NuxtLink>
    <section class="glass-panel space-y-4 rounded-2xl p-5 sm:p-6">
      <div>
        <h1 class="text-xl font-semibold text-slate-950">{{ $t('messages.newTitle') }}</h1>
        <p class="mt-1 text-sm text-slate-500">{{ side === 'buyer' ? $t('messages.newIntro') : $t('messages.newIntroSupplier') }}</p>
      </div>
      <dl class="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
        <template v-if="to">
          <dt class="text-slate-500">{{ side === 'buyer' ? $t('order.supplier') : $t('cases.buyer') }}</dt>
          <dd class="font-medium text-slate-950">{{ to }}</dd>
        </template>
        <dt class="text-slate-500">{{ $t(`messages.about.${about}`) }}</dt>
        <dd class="font-medium text-slate-950" dir="auto">{{ label || subjectId }}</dd>
      </dl>
      <p v-if="failure" class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{{ failure }}</p>
      <MessageComposer :busy="busy" autofocus @send="send" />
      <p class="flex items-start gap-2 text-xs text-slate-500">
        <ShieldCheck class="mt-0.5 size-4 shrink-0 text-brand-600" />
        <span>{{ $t('messages.safety') }}</span>
      </p>
    </section>
  </div>
</template>
