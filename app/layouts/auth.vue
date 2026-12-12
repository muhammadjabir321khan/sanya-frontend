<script setup lang="ts">
import { ArrowLeft, BadgeCheck, Scale, Truck } from 'lucide-vue-next'

/*
 * Sign-in pages (log in, join, forgot password): the portal's dark glass look, with the brand
 * story on the start side and the form in a glass card. On phones only the form shows.
 */
useHead({ bodyAttrs: { style: 'background-color: #08111f' } })

const points = [
  { icon: BadgeCheck, title: 'auth.side.verifiedTitle', text: 'auth.side.verifiedText' },
  { icon: Scale, title: 'auth.side.compareTitle', text: 'auth.side.compareText' },
  { icon: Truck, title: 'auth.side.deliverTitle', text: 'auth.side.deliverText' },
]
</script>

<template>
  <div class="glass glass-backdrop min-h-screen">
    <div class="mx-auto grid min-h-screen max-w-[1400px] gap-5 p-3 md:p-5 lg:grid-cols-[1.05fr_1fr]">
      <!-- Brand side -->
      <aside class="relative hidden flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(150deg,rgb(249_115_22/0.16)_0%,rgb(15_40_70/0.55)_45%,rgb(99_102_241/0.16)_100%)] p-8 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] lg:sticky lg:top-5 lg:flex lg:h-[calc(100vh-2.5rem)] xl:p-10">
        <div aria-hidden="true" class="pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.035)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.035)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(70%_60%_at_30%_40%,black,transparent)]" />
        <div aria-hidden="true" class="pointer-events-none absolute -end-24 -top-24 size-80 rounded-full bg-orange-400/15 blur-3xl" />
        <div aria-hidden="true" class="pointer-events-none absolute -start-20 bottom-0 size-96 rounded-full bg-indigo-500/15 blur-3xl" />

        <NuxtLink to="/" class="relative flex w-fit items-center gap-2.5" :aria-label="$t('brand')">
          <AuthLogo />
          <span class="text-xl font-semibold tracking-tight text-white">{{ $t('brand') }}</span>
        </NuxtLink>

        <div class="relative my-auto max-w-lg py-8">
          <p class="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">
            <span class="size-1.5 rounded-full bg-lime" aria-hidden="true" />{{ $t('home.coverage') }}
          </p>
          <h2 class="text-3xl leading-[1.12] font-semibold tracking-tight text-white xl:text-4xl [@media(min-height:860px)]:xl:text-5xl">{{ $t('auth.side.headline') }}</h2>
          <p class="mt-4 text-base text-white/65">{{ $t('auth.side.sub') }}</p>

          <ul class="mt-8 space-y-4 [@media(max-height:640px)]:hidden">
            <li v-for="p in points" :key="p.title" class="flex gap-4">
              <span class="grid size-10 shrink-0 place-items-center rounded-xl border border-orange-300/25 bg-orange-300/10 text-orange-200">
                <component :is="p.icon" class="size-[18px]" aria-hidden="true" />
              </span>
              <span>
                <span class="block text-sm font-semibold text-white">{{ $t(p.title) }}</span>
                <span class="block text-sm text-white/60">{{ $t(p.text) }}</span>
              </span>
            </li>
          </ul>
        </div>

        <nav class="relative flex gap-4 text-xs text-white/45" :aria-label="$t('legal.nav')">
          <span>© {{ new Date().getFullYear() }} {{ $t('brand') }}</span>
          <NuxtLink to="/legal/terms" class="hover:text-white">{{ $t('legal.terms') }}</NuxtLink>
          <NuxtLink to="/legal/privacy" class="hover:text-white">{{ $t('legal.privacy') }}</NuxtLink>
        </nav>
      </aside>

      <!-- Form side -->
      <div class="flex min-h-[calc(100vh-1.5rem)] flex-col md:min-h-[calc(100vh-2.5rem)]">
        <header class="flex items-center gap-3 px-1 py-1">
          <NuxtLink to="/" class="flex items-center gap-2.5 lg:hidden" :aria-label="$t('brand')">
            <AuthLogo />
            <span class="text-lg font-semibold tracking-tight text-white">{{ $t('brand') }}</span>
          </NuxtLink>
          <NuxtLink to="/products" class="hidden items-center gap-1.5 text-sm text-white/60 transition hover:text-white lg:inline-flex">
            <ArrowLeft class="size-4 rtl:rotate-180" aria-hidden="true" />{{ $t('auth.backToMarket') }}
          </NuxtLink>
          <div class="ms-auto"><LocaleSwitcher /></div>
        </header>

        <main class="flex flex-1 items-center justify-center py-8">
          <div class="w-full max-w-[420px]">
            <slot />
          </div>
        </main>

        <nav class="flex justify-center gap-4 pb-2 text-xs text-white/45 lg:hidden" :aria-label="$t('legal.nav')">
          <NuxtLink to="/legal/terms" class="hover:text-white">{{ $t('legal.terms') }}</NuxtLink>
          <NuxtLink to="/legal/privacy" class="hover:text-white">{{ $t('legal.privacy') }}</NuxtLink>
        </nav>
      </div>
    </div>
  </div>
</template>
