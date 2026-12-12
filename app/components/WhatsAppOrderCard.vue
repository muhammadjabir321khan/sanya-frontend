<script setup lang="ts">
import { Camera, MessageCircle, Mic, Type } from 'lucide-vue-next'

interface WhatsAppOrdering {
  enabled: boolean
  number: string | null
  link: string | null
  voice_notes: boolean
  phone_verified: boolean
}

const api = useApi()
const { data } = await useAsyncData('whatsapp-ordering', async () => (await api<WhatsAppOrdering>('/whatsapp-ordering')).data, { server: false })
</script>

<template>
  <section v-if="data?.enabled" class="card mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
    <span class="grid size-11 shrink-0 place-items-center rounded-full bg-[#25d366]/12 text-[#128c4b]"><MessageCircle class="size-5" aria-hidden="true" /></span>
    <div class="min-w-0 flex-1">
      <h2 class="font-semibold text-slate-900">{{ $t('whatsappOrder.title') }}</h2>
      <p class="mt-0.5 text-sm text-slate-600">{{ $t('whatsappOrder.intro') }}</p>
      <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <li class="flex items-center gap-1.5"><Camera class="size-3.5" aria-hidden="true" />{{ $t('whatsappOrder.photo') }}</li>
        <li v-if="data.voice_notes" class="flex items-center gap-1.5"><Mic class="size-3.5" aria-hidden="true" />{{ $t('whatsappOrder.voice') }}</li>
        <li class="flex items-center gap-1.5"><Type class="size-3.5" aria-hidden="true" />{{ $t('whatsappOrder.text') }}</li>
      </ul>
      <p v-if="!data.phone_verified" class="mt-2 text-xs text-warning">
        {{ $t('whatsappOrder.verifyPhone') }} <NuxtLink to="/account" class="font-medium underline">{{ $t('whatsappOrder.profile') }}</NuxtLink>
      </p>
    </div>
    <a :href="`${data.link}?text=${encodeURIComponent($t('whatsappOrder.starter'))}`" target="_blank" rel="noopener" class="btn-secondary shrink-0" dir="ltr">
      <MessageCircle class="size-4" aria-hidden="true" />{{ data.number }}
    </a>
  </section>
</template>
