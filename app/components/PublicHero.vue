<script setup lang="ts">
/**
 * The dark band at the top of public pages: an eyebrow, the title, a line of context and an
 * optional slot (search, filters). It is in the glass scope, so fields and buttons inside it
 * take the dark style.
 */
withDefaults(defineProps<{ title: string; sub?: string; eyebrow?: string; size?: 'md' | 'lg' }>(), { size: 'md' })
</script>

<template>
  <section class="glass relative overflow-hidden bg-ink">
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_22rem_at_85%_0%,rgb(249_115_22/0.20),transparent_65%)]" />
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.03)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_80%_0%,black,transparent_70%)]" />
    <div class="relative mx-auto max-w-7xl px-4 sm:px-6" :class="size === 'lg' ? 'py-16 md:py-24' : 'py-10 md:py-12'">
      <p v-if="eyebrow" class="mb-4 inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] text-[#fdba74] uppercase">
        <span class="h-px w-5 bg-[#fdba74]/60" aria-hidden="true" />{{ eyebrow }}
      </p>
      <h1 class="max-w-3xl font-semibold tracking-[-0.03em] text-white" :class="size === 'lg' ? 'text-4xl leading-[1.06] md:text-6xl' : 'text-3xl leading-tight md:text-[2.6rem]'">
        <slot name="title">{{ title }}</slot>
      </h1>
      <p v-if="sub" class="mt-3 max-w-2xl leading-relaxed text-white/55" :class="size === 'lg' ? 'text-lg' : 'text-base'">{{ sub }}</p>
      <div v-if="$slots.default" :class="size === 'lg' ? 'mt-8' : 'mt-6'"><slot /></div>
    </div>
  </section>
</template>
