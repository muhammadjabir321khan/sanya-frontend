<script setup lang="ts">
import type { LegalDocumentView } from '~/types/api'

// Public terms of use and privacy policy, in the visitor's language (published versions only).
const route = useRoute()
const { t, locale } = useI18n()
const api = useApi()
const type = computed(() => String(route.params.type))
if (!['terms', 'privacy'].includes(type.value)) throw createError({ statusCode: 404, statusMessage: 'Page not found' })

const { data: doc } = await useAsyncData(
  () => `legal-${type.value}-${locale.value}-${route.query.version ?? ''}`,
  async () => (await api<LegalDocumentView>(`/legal/${type.value}`, { query: { version: route.query.version || undefined }, company: false })).data,
  { watch: [locale, () => route.query.version] },
)
if (!doc.value) throw createError({ statusCode: 404, statusMessage: t('legal.notPublished') })

useSeoMeta({ title: () => doc.value?.title ?? '', description: () => t(`legal.description.${type.value}`) })
</script>

<template>
  <div v-if="doc">
    <PublicHero :title="doc.title" :sub="$t('legal.version', { version: doc.version, date: formatDate(doc.published_at, locale) })" />
    <div class="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_240px]">
      <!-- Rendered by the API from Markdown with HTML escaped. -->
      <article class="legal-body rounded-2xl border border-slate-200/80 bg-white p-6 text-slate-700 shadow-[0_1px_2px_rgb(15_33_41/0.04)] sm:p-10" v-html="doc.html" />
      <aside class="space-y-4 text-sm lg:sticky lg:top-24 lg:self-start">
        <div class="pub-card">
          <p class="pub-card-title">{{ $t('legal.nav') }}</p>
          <ul class="space-y-1">
            <li v-for="d in (['terms', 'privacy'] as const)" :key="d">
              <NuxtLink :to="`/legal/${d}`" class="block rounded-lg px-3 py-2 transition" :class="type === d ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-50'">
                {{ d === 'terms' ? $t('legal.terms') : $t('legal.privacy') }}
              </NuxtLink>
            </li>
          </ul>
        </div>
        <div v-if="doc.versions.length > 1" class="pub-card">
          <p class="pub-card-title">{{ $t('legal.history') }}</p>
          <ul class="space-y-1">
            <li v-for="v in doc.versions" :key="v.version">
              <NuxtLink :to="{ query: { version: v.version } }" class="text-brand-600 hover:underline">
                {{ $t('legal.version', { version: v.version, date: formatDate(v.published_at, locale) }) }}
              </NuxtLink>
            </li>
          </ul>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.legal-body :deep(h2) { margin: 1.75rem 0 0.5rem; font-size: 1.15rem; font-weight: 600; color: var(--color-slate-900); }
.legal-body :deep(h2:first-child), .legal-body :deep(p:first-child) { margin-top: 0; }
.legal-body :deep(strong) { color: var(--color-slate-900); }
.legal-body :deep(p) { margin: 0.75rem 0; line-height: 1.7; }
.legal-body :deep(ul) { margin: 0.75rem 0; padding-inline-start: 1.25rem; list-style: disc; }
.legal-body :deep(li) { margin: 0.35rem 0; line-height: 1.6; }
</style>
