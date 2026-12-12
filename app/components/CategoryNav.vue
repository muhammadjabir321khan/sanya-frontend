<script setup lang="ts">
import type { PartCategory } from '~/types/api'

/** Two-level category tree that sets ?category= on the current route. */
const props = defineProps<{ categories: PartCategory[]; active: string }>()
const route = useRoute()

const to = (slug?: string) => ({ query: { ...route.query, category: slug, page: undefined } })
const openRoot = computed(() => props.categories.find((c) => c.slug === props.active || c.children.some((x) => x.slug === props.active))?.id)
</script>

<template>
  <nav :aria-label="$t('parts.categories')" class="text-sm">
    <h2 class="mb-3 text-[11px] font-medium tracking-[0.12em] text-slate-400 uppercase">{{ $t('parts.categories') }}</h2>
    <NuxtLink :to="to()" class="block rounded-lg px-2.5 py-1.5" :class="!active ? 'bg-slate-100 font-medium text-ink' : 'text-slate-600 hover:bg-slate-50 hover:text-ink'">
      {{ $t('parts.allCategories') }}
    </NuxtLink>
    <details v-for="c in categories" :key="c.id" :open="openRoot === c.id">
      <summary class="cursor-pointer rounded-lg px-2.5 py-1.5 text-slate-600 marker:text-slate-300 hover:bg-slate-50 hover:text-ink" :class="active === c.slug && 'font-medium text-ink'">{{ c.name }}</summary>
      <NuxtLink :to="to(c.slug)" class="block rounded-lg py-1.5 ps-6 text-slate-500 hover:bg-slate-50 hover:text-ink">{{ $t('parts.allIn', { name: c.name }) }}</NuxtLink>
      <NuxtLink
        v-for="s in c.children"
        :key="s.id"
        :to="to(s.slug)"
        class="block rounded-lg py-1.5 ps-6"
        :class="active === s.slug ? 'bg-slate-100 font-medium text-ink' : 'text-slate-500 hover:bg-slate-50 hover:text-ink'"
      >{{ s.name }}</NuxtLink>
    </details>
  </nav>
</template>
