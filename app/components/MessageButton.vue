<script setup lang="ts">
import { MessageSquareText } from 'lucide-vue-next'
import type { ConversationAbout, ConversationSummary } from '~/types/api'

/**
 * "Message the supplier/buyer" for a part, request, quotation or order. Opens the existing thread
 * about it, or a new message. Guests go to log in first.
 */
const props = withDefaults(defineProps<{
  about: ConversationAbout
  id: string
  side?: 'buyer' | 'supplier'
  label?: string
  to?: string
  variant?: 'primary' | 'ghost' | 'outline'
}>(), { side: 'buyer', variant: 'outline' })

const auth = useAuthStore()
const api = useApi()
const route = useRoute()
const busy = ref(false)
const base = computed(() => (props.side === 'buyer' ? '/garage/messages' : '/supplier/messages'))
const allowed = computed(() => !auth.isLoggedIn || auth.can('messages'))

async function open() {
  if (!auth.isLoggedIn) return navigateTo({ path: '/login', query: { redirect: route.fullPath } })
  busy.value = true
  try {
    const res = await api<ConversationSummary[]>(props.side === 'buyer' ? '/conversations' : '/supplier/conversations', { query: { about: props.about, id: props.id } })
    const existing = res.data[0]
    if (existing) return navigateTo(`${base.value}/${existing.id}`)
    return navigateTo({ path: `${base.value}/new`, query: { about: props.about, id: props.id, label: props.label, to: props.to } })
  } catch {
    return navigateTo({ path: `${base.value}/new`, query: { about: props.about, id: props.id, label: props.label, to: props.to } })
  } finally {
    busy.value = false
  }
}

const classes = computed(() => ({
  primary: 'btn-primary',
  ghost: 'btn-ghost',
  outline: 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-60',
}[props.variant]))
</script>

<template>
  <button v-if="allowed" type="button" :class="classes" :disabled="busy" @click="open">
    <MessageSquareText class="size-4" />
    <slot>{{ side === 'buyer' ? $t('messages.start') : $t('messages.startBuyer') }}</slot>
  </button>
</template>
