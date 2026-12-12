<script setup lang="ts">
import type { ConsentRequired } from '~/types/api'

/**
 * Blocking prompt when a new version of the terms or privacy policy needs the user's consent
 * (UAE PDPL). The user can read the documents, accept, or log out.
 */
const auth = useAuthStore()
const api = useApi()
const busy = ref(false)
const error = ref('')
const route = useRoute()
// In the dark portal theme the prompt matches the glass look (it sits outside the layout).
const { dark } = usePortalTheme()
const inPortal = computed(() => route.meta.layout === 'portal' && dark.value)
// Not over the legal pages themselves, so the documents can be read before accepting.
const show = computed(() => auth.isLoggedIn && !auth.limited && auth.consentsRequired.length > 0 && !route.path.startsWith('/legal'))

async function accept() {
  busy.value = true
  error.value = ''
  try {
    const res = await api<{ consents_required: ConsentRequired[] }>('/account/privacy/consents', {
      method: 'POST', body: { types: auth.consentsRequired.map((c) => c.type) }, company: false,
    })
    auth.consentsRequired = res.data.consents_required
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="consent-title">
    <div class="w-full max-w-lg space-y-4 rounded-2xl p-6 shadow-2xl" :class="inPortal ? 'glass border border-slate-200 bg-popover text-slate-900' : 'bg-surface'">
      <h2 id="consent-title" class="text-lg font-semibold">{{ $t('legal.updatedTitle') }}</h2>
      <p class="text-sm text-slate-600">{{ $t('legal.updatedText') }}</p>
      <ul class="space-y-2 text-sm">
        <li v-for="c in auth.consentsRequired" :key="c.type" class="rounded-lg border border-slate-200 p-3">
          <NuxtLink :to="`/legal/${c.type}`" target="_blank" class="font-medium text-brand-600 hover:underline">{{ c.title }}</NuxtLink>
          <span class="text-slate-500"> · {{ c.version }}</span>
          <p v-if="c.changes" class="mt-1 text-slate-600">{{ c.changes }}</p>
        </li>
      </ul>
      <p v-if="error" class="field-error">{{ error }}</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-primary" :disabled="busy" @click="accept">{{ $t('legal.accept') }}</button>
        <button type="button" class="btn-ghost" @click="auth.logout().then(() => navigateTo('/'))">{{ $t('nav.logout') }}</button>
      </div>
    </div>
  </div>
</template>
