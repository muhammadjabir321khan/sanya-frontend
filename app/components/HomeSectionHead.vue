<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

/** Section title on the home page, with an optional "see all" link. */
defineProps<{ title: string; sub?: string; link?: { to: RouteLocationRaw; label: string } }>()
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
    <div>
      <h2 class="text-2xl font-semibold tracking-[-0.02em] text-ink md:text-[1.7rem]">{{ title }}</h2>
      <p v-if="sub" class="mt-1 text-sm text-slate-500">{{ sub }}</p>
    </div>
    <NuxtLink v-if="link" :to="link.to" class="group inline-flex items-center gap-1 text-sm font-medium text-slate-600 transition hover:text-ink">
      {{ link.label }}<ArrowRight class="size-4 transition group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>
